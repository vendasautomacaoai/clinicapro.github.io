import type { NextFunction, Request, Response } from 'express';
import type {
  LgpdConsentRecord,
  LgpdConsentScope,
  Patient,
  StaffRole,
} from '../src/types.ts';
import type { ClinicDatabase } from './store.ts';
import { generateId, mutateDatabase, readDatabase } from './store.ts';
import type { PatientSessionPayload, SessionPayload } from './auth.ts';
import { verifyPatientToken, verifySessionToken } from './auth.ts';

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
  patientSession?: PatientSessionPayload;
}

const ALL_STAFF_ROLES: StaffRole[] = [
  'developer',
  'owner',
  'manager',
  'doctor',
  'dentist',
  'health_pro',
  'reception',
];

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }
  const payload = verifySessionToken(header.slice('Bearer '.length).trim());
  if (!payload) {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
    return;
  }
  if (payload.sub !== 'admin-env') {
    const db = readDatabase();
    const staff = db.staff.find((s) => s.id === payload.sub);
    if (!staff || !staff.active) {
      res.status(401).json({ error: 'Usuário desativado ou não encontrado.' });
      return;
    }
  }
  req.authUser = payload;
  next();
}

function requireRoles(roles: StaffRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Acesso negado para este perfil.' });
      return;
    }
    next();
  };
}

function requirePatientAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação do paciente necessária.' });
    return;
  }
  const payload = verifyPatientToken(header.slice('Bearer '.length).trim());
  if (!payload) {
    res.status(401).json({ error: 'Sessão do paciente inválida ou expirada.' });
    return;
  }
  const db = readDatabase();
  const pat = db.patients.find((p) => p.id === payload.patientId);
  if (!pat) {
    res.status(401).json({ error: 'Cadastro do paciente não localizado.' });
    return;
  }
  req.patientSession = payload;
  next();
}

const VALID_SCOPES: LgpdConsentScope[] = [
  'coleta_dados_cadastrais',
  'dados_sensiveis_saude',
  'teleatendimento_ia',
  'comunicacoes_clinicas',
];

function cleanStr(val: unknown, max = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

export function extractRequestMeta(req: Request): { ipAddress: string; userAgent: string } {
  const fwd = req.headers['x-forwarded-for'];
  const rawIp =
    typeof fwd === 'string'
      ? fwd.split(',')[0].trim()
      : Array.isArray(fwd) && fwd[0]
        ? fwd[0].trim()
        : req.ip || req.socket?.remoteAddress || '';
  const ipAddress = rawIp.replace(/^::ffff:/, '').slice(0, 64) || 'indisponivel';
  const rawUa = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const userAgent = rawUa.trim().slice(0, 160) || 'desconhecido';
  return { ipAddress, userAgent };
}

export function normalizeLgpdScopes(
  rawScopes: unknown,
  includeCommunications = false,
): LgpdConsentScope[] {
  const base: LgpdConsentScope[] = Array.isArray(rawScopes)
    ? rawScopes.filter((s): s is LgpdConsentScope =>
        VALID_SCOPES.includes(s as LgpdConsentScope),
      )
    : [];
  const set = new Set<LgpdConsentScope>(
    base.length > 0 ? base : ['coleta_dados_cadastrais', 'dados_sensiveis_saude'],
  );
  if (includeCommunications) {
    set.add('comunicacoes_clinicas');
  }
  return Array.from(set);
}

export function recordAutomaticLgpdConsent(
  db: ClinicDatabase,
  params: {
    patient: Patient;
    scopes: LgpdConsentScope[];
    channel: LgpdConsentRecord['channel'];
    collectedBy: string;
    actorId: string;
    actorName: string;
    actorRole: StaffRole | 'patient';
    purpose?: string;
    legalBasis?: string;
    ipAddress?: string;
    userAgent?: string;
    timestamp?: string;
  },
): LgpdConsentRecord {
  const now = params.timestamp || new Date().toISOString();
  const termVersion = db.lgpdPolicy?.termVersion || 'v2026.1';
  const scopes = normalizeLgpdScopes(params.scopes);
  const legalBasis =
    params.legalBasis ||
    'Consentimento do Titular e Tutela da Saúde (Art. 7º, I e Art. 11, I e II, f da Lei nº 13.709/2018)';

  const record: LgpdConsentRecord = {
    id: generateId('lgpd'),
    patientId: params.patient.id,
    patientNameSnapshot: params.patient.fullName,
    patientProtocolSnapshot: params.patient.protocolCode,
    termVersion,
    purpose:
      params.purpose ||
      'Coleta cadastral, atendimento assistencial e tratamento de dados pessoais sensíveis de saúde em prontuário eletrônico.',
    legalBasis,
    scopes,
    status: 'ativo',
    channel: params.channel,
    collectedBy: params.collectedBy,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    grantedAt: now,
  };

  db.lgpdConsents.unshift(record);
  params.patient.consentAcceptedAt = now;
  params.patient.lgpdConsentStatus = 'ativo';
  params.patient.lgpdTermVersion = termVersion;
  params.patient.lgpdSensitiveHealthConsent = scopes.includes('dados_sensiveis_saude');
  params.patient.lgpdCommunicationsConsent = scopes.includes('comunicacoes_clinicas');
  params.patient.updatedAt = now;

  db.auditLogs.unshift({
    id: generateId('aud'),
    timestamp: now,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: 'LGPD_CONSENT_GRANTED',
    targetType: 'lgpd_consent',
    targetId: record.id,
    patientId: params.patient.id,
    legalBasis,
    ipAddress: params.ipAddress,
    summary: `Consentimento LGPD (${termVersion}) registrado via ${params.channel} para ${params.patient.fullName} (${params.patient.protocolCode || params.patient.id}) · Escopos: ${scopes.join(', ')}.`,
  });

  return record;
}

export function revokePatientLgpdConsent(
  db: ClinicDatabase,
  params: {
    consent?: LgpdConsentRecord;
    patient: Patient;
    reason: string;
    actorId: string;
    actorName: string;
    actorRole: StaffRole | 'patient';
    ipAddress?: string;
  },
): LgpdConsentRecord | null {
  const now = new Date().toISOString();
  const target =
    params.consent ||
    db.lgpdConsents.find((c) => c.patientId === params.patient.id && c.status === 'ativo');

  if (!target) {
    params.patient.lgpdConsentStatus = 'revogado';
    params.patient.lgpdCommunicationsConsent = false;
    params.patient.updatedAt = now;
    db.auditLogs.unshift({
      id: generateId('aud'),
      timestamp: now,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: 'LGPD_CONSENT_REVOKED',
      targetType: 'lgpd_consent',
      targetId: params.patient.id,
      patientId: params.patient.id,
      legalBasis: 'Revogação pelo Titular (Art. 8º, §5º LGPD) · Guarda legal CFM nº 1.821/2007',
      ipAddress: params.ipAddress,
      summary: `Consentimento LGPD de ${params.patient.fullName} revogado por ${params.actorName}. Motivo: ${params.reason}`,
    });
    return null;
  }

  for (const item of db.lgpdConsents) {
    if (item.patientId === params.patient.id && item.status === 'ativo' && (!params.consent || item.id === target.id)) {
      item.status = 'revogado';
      item.revokedAt = now;
      item.revocationReason = params.reason;
    }
  }

  const stillHasActive = db.lgpdConsents.some(
    (c) => c.patientId === params.patient.id && c.status === 'ativo',
  );
  params.patient.lgpdConsentStatus = stillHasActive ? 'ativo' : 'revogado';
  if (!stillHasActive) {
    params.patient.lgpdCommunicationsConsent = false;
  }
  params.patient.updatedAt = now;

  db.auditLogs.unshift({
    id: generateId('aud'),
    timestamp: now,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: 'LGPD_CONSENT_REVOKED',
    targetType: 'lgpd_consent',
    targetId: target.id,
    patientId: params.patient.id,
    legalBasis: 'Revogação pelo Titular (Art. 8º, §5º LGPD) · Guarda legal CFM nº 1.821/2007',
    ipAddress: params.ipAddress,
    summary: `Termo LGPD ${target.id} (${params.patient.fullName}) revogado por ${params.actorName}. Motivo: ${params.reason}`,
  });

  return target;
}

export function registerLgpdRoutes(app: import('express').Express): void {
  // Public LGPD notice (zero PII)
  app.get('/api/public/lgpd-policy', (_req: Request, res: Response) => {
    const db = readDatabase();
    res.json({
      clinicName: db.siteConfig.tradeName || db.siteConfig.clinicName,
      policy: db.lgpdPolicy,
    });
  });

  // Admin LGPD overview, consents, pending patients, and legal audit trail
  app.get(
    '/api/admin/lgpd/overview',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const actor = req.authUser!;
      const canViewFullAudit =
        actor.role === 'developer' || actor.role === 'owner' || actor.role === 'manager';

      const totalPatients = db.patients.length;
      let consentedPatients = 0;
      let revokedPatients = 0;
      let pendingPatients = 0;

      const pendingPatientsList: Array<{
        id: string;
        fullName: string;
        protocolCode?: string;
        phone: string;
        lgpdConsentStatus: 'pendente' | 'ativo' | 'revogado';
      }> = [];

      for (const p of db.patients) {
        const hasActive =
          p.lgpdConsentStatus === 'ativo' ||
          Boolean(p.consentAcceptedAt && p.lgpdConsentStatus !== 'revogado') ||
          db.lgpdConsents.some((c) => c.patientId === p.id && c.status === 'ativo');
        const isRevoked =
          !hasActive &&
          (p.lgpdConsentStatus === 'revogado' ||
            db.lgpdConsents.some((c) => c.patientId === p.id && c.status === 'revogado'));

        if (hasActive) {
          consentedPatients += 1;
        } else if (isRevoked) {
          revokedPatients += 1;
          pendingPatientsList.push({
            id: p.id,
            fullName: p.fullName,
            protocolCode: p.protocolCode,
            phone: p.phone,
            lgpdConsentStatus: 'revogado',
          });
        } else {
          pendingPatients += 1;
          pendingPatientsList.push({
            id: p.id,
            fullName: p.fullName,
            protocolCode: p.protocolCode,
            phone: p.phone,
            lgpdConsentStatus: 'pendente',
          });
        }
      }

      const activeConsents = db.lgpdConsents.filter((c) => c.status === 'ativo').length;
      const revokedConsents = db.lgpdConsents.filter((c) => c.status === 'revogado').length;

      res.json({
        policy: db.lgpdPolicy,
        summary: {
          totalPatients,
          consentedPatients,
          pendingPatients,
          revokedPatients,
          totalConsents: db.lgpdConsents.length,
          activeConsents,
          revokedConsents,
          auditLogsCount: db.auditLogs.length,
        },
        consents: db.lgpdConsents.slice(0, 200),
        pendingPatientsList,
        auditLogs: canViewFullAudit ? db.auditLogs.slice(0, 250) : [],
      });
    },
  );

  // Register or renew patient LGPD consent at clinic
  app.post(
    '/api/admin/lgpd/consents',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const patientId = cleanStr(req.body?.patientId, 64);
      const purpose = cleanStr(req.body?.purpose, 400);
      const legalBasis = cleanStr(req.body?.legalBasis, 200);
      const rawChannel = cleanStr(req.body?.channel, 32);
      const channel: LgpdConsentRecord['channel'] =
        rawChannel === 'prontuario_ia' || rawChannel === 'portal_paciente'
          ? rawChannel
          : 'recepcao';
      const scopes = normalizeLgpdScopes(
        req.body?.scopes,
        Boolean(req.body?.includeCommunications),
      );
      const { ipAddress, userAgent } = extractRequestMeta(req);

      if (!patientId) {
        res.status(400).json({ error: 'Selecione o paciente para registrar o consentimento.' });
        return;
      }

      const outcome = await mutateDatabase((db) => {
        const patient = db.patients.find((p) => p.id === patientId);
        if (!patient) {
          return { status: 404 as const, error: 'Paciente não encontrado.' };
        }
        const consent = recordAutomaticLgpdConsent(db, {
          patient,
          scopes,
          channel,
          collectedBy: actor.name,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          purpose: purpose || undefined,
          legalBasis: legalBasis || undefined,
          ipAddress,
          userAgent,
        });
        return { status: 201 as const, data: consent };
      });

      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ consent: outcome.data });
    },
  );

  // Revoke a consent record (Developer, Owner, Manager)
  app.patch(
    '/api/admin/lgpd/consents/:id/revoke',
    requireAuth,
    requireRoles(['developer', 'owner', 'manager']),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const consentId = cleanStr(req.params.id, 64);
      const reason =
        cleanStr(req.body?.reason, 300) ||
        'Solicitação formal de revogação registrada pela administração.';
      const { ipAddress } = extractRequestMeta(req);

      const outcome = await mutateDatabase((db) => {
        const consent = db.lgpdConsents.find((c) => c.id === consentId);
        if (!consent) {
          return { status: 404 as const, error: 'Registro de consentimento não encontrado.' };
        }
        if (consent.status === 'revogado') {
          return { status: 400 as const, error: 'Este consentimento já foi revogado.' };
        }
        const patient = db.patients.find((p) => p.id === consent.patientId);
        if (!patient) {
          consent.status = 'revogado';
          consent.revokedAt = new Date().toISOString();
          consent.revocationReason = reason;
          return { status: 200 as const, data: consent };
        }

        const revoked = revokePatientLgpdConsent(db, {
          consent,
          patient,
          reason,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          ipAddress,
        });
        return { status: 200 as const, data: revoked || consent };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ consent: outcome.data });
    },
  );

  // Update LGPD Governance Policy & DPO details (Developer & Owner)
  app.patch(
    '/api/admin/lgpd/policy',
    requireAuth,
    requireRoles(['developer', 'owner']),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const dpoName = cleanStr(req.body?.dpoName, 120);
      const dpoEmail = cleanStr(req.body?.dpoEmail, 160).toLowerCase();
      const termVersion = cleanStr(req.body?.termVersion, 32);
      const policySummary = cleanStr(req.body?.policySummary, 1000);
      const retentionNum = Number(req.body?.retentionYears);
      const retentionYears =
        Number.isFinite(retentionNum) && retentionNum >= 5 && retentionNum <= 50
          ? Math.round(retentionNum)
          : undefined;
      const { ipAddress } = extractRequestMeta(req);

      if (!dpoName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dpoEmail) || !termVersion) {
        res.status(400).json({
          error: 'Informe nome do Encarregado (DPO), e-mail válido e versão do termo.',
        });
        return;
      }

      const policy = await mutateDatabase((db) => {
        const now = new Date().toISOString();
        db.lgpdPolicy = {
          dpoName,
          dpoEmail,
          termVersion,
          retentionYears: retentionYears ?? db.lgpdPolicy?.retentionYears ?? 20,
          policySummary: policySummary || db.lgpdPolicy.policySummary,
          updatedAt: now,
        };
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'LGPD_POLICY_UPDATE',
          targetType: 'lgpd_consent',
          targetId: 'lgpd-policy',
          legalBasis: 'Governança e Transparência (Art. 41 e Art. 50 LGPD)',
          ipAddress,
          summary: `Política LGPD e DPO (${dpoName} · ${termVersion}) atualizados por ${actor.name}.`,
        });
        return db.lgpdPolicy;
      });

      res.json({ policy });
    },
  );

  // Legal Audit & Compliance Export (Developer, Owner, Manager)
  app.get(
    '/api/admin/lgpd/audit-export',
    requireAuth,
    requireRoles(['developer', 'owner', 'manager']),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const { ipAddress } = extractRequestMeta(req);

      const snapshot = await mutateDatabase((db) => {
        const now = new Date().toISOString();
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'LGPD_AUDIT_EXPORT',
          targetType: 'lgpd_consent',
          targetId: 'audit-export',
          legalBasis: 'Prestação de Contas ANPD (Art. 37 LGPD)',
          ipAddress,
          summary: `Relatório legal de conformidade LGPD e logs de auditoria exportado por ${actor.name}.`,
        });
        return {
          exportedAt: now,
          exportedBy: actor.name,
          clinic: {
            clinicName: db.siteConfig.tradeName || db.siteConfig.clinicName,
            legalName: db.siteConfig.legalName,
            cnpj: db.siteConfig.cnpj,
          },
          policy: db.lgpdPolicy,
          consents: db.lgpdConsents,
          auditLogs: db.auditLogs,
        };
      });

      res.json(snapshot);
    },
  );

  // Patient Portal LGPD Self-Service: grant/renew consent
  app.post(
    '/api/patient-portal/lgpd-consent',
    requirePatientAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const patientId = req.patientSession!.patientId;
      const scopes = normalizeLgpdScopes(
        req.body?.scopes,
        Boolean(req.body?.includeCommunications),
      );
      const { ipAddress, userAgent } = extractRequestMeta(req);

      const outcome = await mutateDatabase((db) => {
        const patient = db.patients.find((p) => p.id === patientId);
        if (!patient) return null;
        return recordAutomaticLgpdConsent(db, {
          patient,
          scopes,
          channel: 'portal_paciente',
          collectedBy: patient.fullName,
          actorId: patient.id,
          actorName: patient.fullName,
          actorRole: 'patient',
          ipAddress,
          userAgent,
        });
      });

      if (!outcome) {
        res.status(404).json({ error: 'Paciente não encontrado.' });
        return;
      }
      res.status(201).json({ consent: outcome });
    },
  );

  // Patient Portal LGPD Self-Service: revoke consent (Art. 8, §5)
  app.post(
    '/api/patient-portal/lgpd-revoke',
    requirePatientAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const patientId = req.patientSession!.patientId;
      const reason =
        cleanStr(req.body?.reason, 300) ||
        'Revogação solicitada diretamente pelo titular no Portal do Paciente.';
      const { ipAddress } = extractRequestMeta(req);

      const outcome = await mutateDatabase((db) => {
        const patient = db.patients.find((p) => p.id === patientId);
        if (!patient) return { found: false as const };
        const consent = revokePatientLgpdConsent(db, {
          patient,
          reason,
          actorId: patient.id,
          actorName: patient.fullName,
          actorRole: 'patient',
          ipAddress,
        });
        return { found: true as const, consent };
      });

      if (!outcome.found) {
        res.status(404).json({ error: 'Paciente não encontrado.' });
        return;
      }
      res.json({ ok: true, consent: outcome.consent });
    },
  );

  // Patient Portal LGPD Art. 18 Data Portability Export
  app.get(
    '/api/patient-portal/lgpd-export',
    requirePatientAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const patientId = req.patientSession!.patientId;
      const { ipAddress } = extractRequestMeta(req);

      const payload = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === patientId);
        if (!pat) return null;
        const now = new Date().toISOString();
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: pat.id,
          actorName: pat.fullName,
          actorRole: 'patient',
          action: 'LGPD_DATA_PORTABILITY_EXPORT',
          targetType: 'lgpd_consent',
          targetId: pat.id,
          patientId: pat.id,
          legalBasis: 'Direito de Acesso e Portabilidade do Titular (Art. 18, II e V LGPD)',
          ipAddress,
          summary: `Titular ${pat.fullName} exportou seus dados pessoais e termos LGPD pelo Portal do Paciente.`,
        });
        return {
          exportedAt: now,
          clinic: {
            clinicName: db.siteConfig.tradeName || db.siteConfig.clinicName,
            dpo: db.lgpdPolicy,
          },
          patient: {
            protocolCode: pat.protocolCode,
            fullName: pat.fullName,
            cpf: pat.cpf,
            birthDate: pat.birthDate,
            phone: pat.phone,
            whatsapp: pat.whatsapp,
            email: pat.email,
            address: pat.address,
            insurance: pat.insurance,
            lgpdConsentStatus: pat.lgpdConsentStatus,
            lgpdTermVersion: pat.lgpdTermVersion,
            consentAcceptedAt: pat.consentAcceptedAt,
          },
          consents: db.lgpdConsents.filter((c) => c.patientId === pat.id),
          appointments: db.appointments.filter((a) => a.patientId === pat.id),
          documents: db.clinicalDocuments.filter(
            (d) => d.patientId === pat.id && d.releasedToPatient,
          ),
        };
      });

      if (!payload) {
        res.status(404).json({ error: 'Paciente não encontrado.' });
        return;
      }
      res.json(payload);
    },
  );
}
