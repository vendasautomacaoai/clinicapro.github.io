import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import type {
  ClinicalDocument,
  ClinicalDocumentType,
  DentalOdontogram,
  DentalTreatmentItem,
  FinancialEntryKind,
  FinancialStatus,
  InternalChatMessage,
  PatientAttachment,
  PaymentMethod,
  StaffRole,
  ToothCondition,
} from '../src/types.ts';
import {
  runClinicalAssistant,
  runConsultationTranscription,
  runExamAnalysis,
} from './ai.ts';
import {
  signPatientToken,
  verifyPatientToken,
  verifySessionToken,
} from './auth.ts';
import type { PatientSessionPayload, SessionPayload } from './auth.ts';
import {
  generateId,
  generateRequestProtocolCode,
  mutateDatabase,
  readDatabase,
} from './store.ts';

import { extractRequestMeta, recordAutomaticLgpdConsent } from './lgpd.ts';

export interface PatientAuthenticatedRequest extends Request {
  authUser?: SessionPayload;
  patientSession?: PatientSessionPayload;
}

type AuthReq = PatientAuthenticatedRequest;

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanNum(value: unknown, min: number, max: number): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return n;
}

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function requireStaffAuth(req: AuthReq, res: Response, next: NextFunction): void {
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

function requireStaffRoles(roles: StaffRole[]) {
  return (req: AuthReq, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({
        error: 'Acesso negado para este perfil.',
      });
      return;
    }
    next();
  };
}

function requirePatientAuth(req: AuthReq, res: Response, next: NextFunction): void {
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

const CLINICAL_ROLES: StaffRole[] = ['developer', 'owner', 'doctor', 'dentist', 'health_pro'];
const ALL_STAFF_ROLES: StaffRole[] = [
  'developer',
  'owner',
  'manager',
  'doctor',
  'dentist',
  'health_pro',
  'reception',
];
const ADMIN_OPS_ROLES: StaffRole[] = ['developer', 'owner', 'manager', 'reception'];

const VALID_DOC_TYPES: ClinicalDocumentType[] = [
  'Receita médica',
  'Receita odontológica',
  'Atestado médico',
  'Declaração de comparecimento',
  'Declaração odontológica',
  'Relatório clínico',
  'Solicitação de exames',
  'Encaminhamento',
  'Orientações ao paciente',
];

const VALID_PAYMENT_METHODS: PaymentMethod[] = [
  'PIX',
  'Cartão Crédito',
  'Cartão Débito',
  'Boleto',
  'Convênio',
  'Dinheiro',
];

const VALID_FIN_STATUSES: FinancialStatus[] = ['pendente', 'pago', 'reembolsado', 'cancelado'];

const VALID_TOOTH_CONDITIONS: ToothCondition[] = [
  'higido',
  'carie',
  'restauracao',
  'canal',
  'coroa',
  'implante',
  'extracao',
];

export function registerExtraRoutes(app: Express): void {
  // 1. Multi-Unit / Branches
  app.get(
    '/api/admin/units',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    (_req: AuthReq, res: Response) => {
      const db = readDatabase();
      res.json({ units: db.units });
    },
  );

  app.post(
    '/api/admin/units',
    requireStaffAuth,
    requireStaffRoles(['developer', 'owner', 'manager']),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const name = cleanStr(req.body?.name, 100);
      const address = cleanStr(req.body?.address, 220);
      const phone = cleanStr(req.body?.phone, 40);
      const hours = cleanStr(req.body?.hours, 120) || '08:00 às 18:00';
      if (name.length < 2 || address.length < 5) {
        res.status(400).json({ error: 'Nome da unidade e endereço são obrigatórios.' });
        return;
      }

      const unit = await mutateDatabase((db) => {
        const now = new Date().toISOString();
        const item = {
          id: generateId('uni'),
          name,
          address,
          phone,
          hours,
          active: true,
          createdAt: now,
        };
        db.units.push(item);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'UNIT_CREATE',
          targetType: 'unit',
          targetId: item.id,
          summary: `Unidade/filial "${item.name}" cadastrada por ${actor.name}.`,
        });
        return item;
      });
      res.status(201).json({ unit });
    },
  );

  app.delete(
    '/api/admin/units/:id',
    requireStaffAuth,
    requireStaffRoles(['developer', 'owner', 'manager']),
    async (req: AuthReq, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const actor = req.authUser!;
      const outcome = await mutateDatabase((db) => {
        const idx = db.units.findIndex((u) => u.id === id);
        if (idx === -1) return { status: 404 as const, error: 'Unidade não encontrada.' };
        const [removed] = db.units.splice(idx, 1);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'UNIT_DELETE',
          targetType: 'unit',
          targetId: removed.id,
          summary: `Unidade "${removed.name}" removida por ${actor.name}.`,
        });
        return { status: 200 as const, data: { deletedId: removed.id } };
      });
      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json(outcome.data);
    },
  );

  // 2. Waiting List
  app.get(
    '/api/admin/waiting-list',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    (_req: AuthReq, res: Response) => {
      const db = readDatabase();
      res.json({ waitingList: db.waitingList });
    },
  );

  app.post(
    '/api/admin/waiting-list',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    async (req: AuthReq, res: Response) => {
      const patientId = cleanStr(req.body?.patientId, 64);
      const specialty = cleanStr(req.body?.specialty, 100) || 'Clínica Médica';
      const preferredPeriod: 'Manhã' | 'Tarde' | 'Qualquer horário' =
        req.body?.preferredPeriod === 'Manhã'
          ? 'Manhã'
          : req.body?.preferredPeriod === 'Tarde'
            ? 'Tarde'
            : 'Qualquer horário';
      const priority: 'Normal' | 'Prioritário' =
        req.body?.priority === 'Prioritário' ? 'Prioritário' : 'Normal';
      const notes = cleanStr(req.body?.notes, 400);

      const outcome = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === patientId);
        if (!pat) return { status: 404 as const, error: 'Paciente não encontrado.' };
        const item = {
          id: generateId('wl'),
          patientId: pat.id,
          patientName: pat.fullName,
          patientPhone: pat.phone,
          specialty,
          preferredPeriod,
          priority,
          notes,
          status: 'aguardando' as const,
          createdAt: new Date().toISOString(),
        };
        db.waitingList.unshift(item);
        return { status: 201 as const, data: item };
      });
      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ item: outcome.data });
    },
  );

  app.patch(
    '/api/admin/waiting-list/:id/status',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    async (req: AuthReq, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const status = cleanStr(req.body?.status, 32);
      if (
        status !== 'aguardando' &&
        status !== 'chamado' &&
        status !== 'agendado' &&
        status !== 'removido'
      ) {
        res.status(400).json({ error: 'Status inválido.' });
        return;
      }
      await mutateDatabase((db) => {
        const item = db.waitingList.find((w) => w.id === id);
        if (item) item.status = status;
      });
      res.json({ ok: true });
    },
  );

  // 3. Patient Attachments (PDF, JPG, PNG)
  app.post(
    '/api/admin/patients/:id/attachments',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    async (req: AuthReq, res: Response) => {
      const patientId = cleanStr(req.params.id, 64);
      const actor = req.authUser!;
      const name = cleanStr(req.body?.name, 140);
      const category =
        req.body?.category === 'Exame' ||
        req.body?.category === 'Documento' ||
        req.body?.category === 'Fotografia' ||
        req.body?.category === 'PDF'
          ? req.body.category
          : 'Documento';
      const mimeType = cleanStr(req.body?.mimeType, 80);
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';

      const ALLOWED_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
      if (!name || !ALLOWED_MIMES.includes(mimeType)) {
        res.status(400).json({ error: 'Formato inválido. Envie PDF, JPG, PNG ou WEBP.' });
        return;
      }
      if (dataUrl.length > 6_000_000) {
        res.status(400).json({ error: 'Arquivo excede o limite de 4 MB.' });
        return;
      }
      if (dataUrl && !dataUrl.startsWith(`data:${mimeType};base64,`)) {
        res.status(400).json({ error: 'Conteúdo do arquivo incompatível com o tipo declarado.' });
        return;
      }

      const outcome = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === patientId);
        if (!pat) return { status: 404 as const, error: 'Paciente não encontrado.' };
        if (!Array.isArray(pat.attachments)) pat.attachments = [];
        const att: PatientAttachment = {
          id: generateId('att'),
          name,
          category,
          mimeType,
          sizeBytes: Math.round((dataUrl.length * 3) / 4),
          dataUrl: dataUrl || undefined,
          uploadedAt: new Date().toISOString(),
          uploadedBy: actor.name,
        };
        pat.attachments.unshift(att);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: att.uploadedAt,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PATIENT_ATTACHMENT_ADD',
          targetType: 'patient',
          targetId: pat.id,
          summary: `Anexo "${att.name}" (${att.category}) adicionado ao cadastro de ${pat.fullName}.`,
        });
        return { status: 201 as const, data: att };
      });
      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ attachment: outcome.data });
    },
  );

  // 4. Server-side AI Modules (@google/genai)
  app.post(
    '/api/ai/clinical-assistant',
    requireStaffAuth,
    requireStaffRoles(CLINICAL_ROLES),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const patientId = cleanStr(req.body?.patientId, 64);
      const symptoms = cleanStr(req.body?.symptoms, 3000);
      const clinicalQuestion = cleanStr(req.body?.clinicalQuestion, 1500);
      if (!symptoms && !clinicalQuestion) {
        res.status(400).json({ error: 'Informe os sintomas ou a dúvida clínica para análise.' });
        return;
      }

      const db = readDatabase();
      let patientContext = 'Paciente não selecionado (análise contextual geral).';
      if (patientId) {
        const pat = db.patients.find((p) => p.id === patientId);
        if (pat) {
          const recs = db.medicalRecords
            .filter((r) => r.patientId === pat.id)
            .slice(0, 3)
            .map((r) => `${r.date}: ${r.chiefComplaint} -> ${r.diagnosis} (${r.icd10Code})`)
            .join('\n');
          patientContext = [
            `Idade/Nasc: ${pat.birthDate} | Sexo: ${pat.sex || 'Não informado'}`,
            `Alergias: ${pat.allergies.join(', ') || 'Nenhuma informada'}`,
            `Condições crônicas: ${pat.chronicConditions.join(', ') || 'Nenhuma informada'}`,
            `Medicações em uso: ${(pat.medicationsInUse || []).join(', ') || 'Nenhuma informada'}`,
            recs ? `Últimos atendimentos:\n${recs}` : '',
          ]
            .filter(Boolean)
            .join('\n');
        }
      }

      try {
        const output = await runClinicalAssistant({
          patientContext,
          symptoms,
          clinicalQuestion,
          specialty: actor.specialty || 'Clínica Médica',
        });

        await mutateDatabase((state) => {
          state.auditLogs.unshift({
            id: generateId('aud'),
            timestamp: new Date().toISOString(),
            actorId: actor.sub,
            actorName: actor.name,
            actorRole: actor.role,
            action: 'AI_CLINICAL_ASSISTANT',
            targetType: 'medical_record',
            targetId: patientId || 'general',
            summary: `IA Assistente Clínico consultada por ${actor.name}.`,
          });
        });

        res.json({ analysis: output });
      } catch (err) {
        const errorObj = err as Error & { statusCode?: number };
        res.status(errorObj.statusCode || 500).json({
          error: errorObj.message || 'Erro ao consultar assistente clínico de IA.',
        });
      }
    },
  );

  app.get(
    '/api/admin/patients/:id/exam-analyses',
    requireStaffAuth,
    requireStaffRoles(CLINICAL_ROLES),
    (req: AuthReq, res: Response) => {
      const patientId = cleanStr(req.params.id, 64);
      const db = readDatabase();
      const analyses = db.examAnalyses
        .filter((e) => e.patientId === patientId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ analyses });
    },
  );

  app.post(
    '/api/ai/analyze-exam',
    requireStaffAuth,
    requireStaffRoles(CLINICAL_ROLES),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const patientId = cleanStr(req.body?.patientId, 64);
      const fileName = cleanStr(req.body?.fileName, 140) || 'exame-enviado';
      const mimeType = cleanStr(req.body?.mimeType, 80);
      const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64 : '';
      const examTextNotes = cleanStr(req.body?.examTextNotes, 4000);
      const isDental = Boolean(req.body?.isDental);

      if (!patientId) {
        res.status(400).json({ error: 'Selecione um paciente para vincular a análise.' });
        return;
      }
      if (!fileBase64 && !examTextNotes) {
        res.status(400).json({ error: 'Envie um arquivo (PDF/JPG/PNG) ou o texto do exame.' });
        return;
      }
      const ALLOWED_EXAM_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
      if (fileBase64 && !ALLOWED_EXAM_MIMES.includes(mimeType)) {
        res.status(400).json({ error: 'Formato de exame não suportado. Use PDF, JPG, PNG ou WEBP.' });
        return;
      }
      if (fileBase64.length > 8_000_000) {
        res.status(400).json({ error: 'Arquivo muito grande para análise (máximo ~6 MB).' });
        return;
      }

      const db = readDatabase();
      const patient = db.patients.find((p) => p.id === patientId);
      if (!patient) {
        res.status(404).json({ error: 'Paciente não encontrado.' });
        return;
      }

      const previousExamsContext = db.examAnalyses
        .filter((e) => e.patientId === patientId)
        .slice(0, 3)
        .map((e) => `${e.createdAt.slice(0, 10)} (${e.examType}): ${e.extractedSummary}`)
        .join('\n');

      try {
        const aiResult = await runExamAnalysis({
          fileBase64: fileBase64 || undefined,
          mimeType: mimeType || undefined,
          examTextNotes,
          previousExamsContext,
          isDental,
        });

        const record = await mutateDatabase((state) => {
          const item = {
            id: generateId('exm'),
            patientId: patient.id,
            patientName: patient.fullName,
            doctorId: actor.sub,
            doctorName: actor.name,
            examType: aiResult.examType,
            fileName,
            mimeType: mimeType || 'text/plain',
            extractedSummary: aiResult.extractedSummary,
            outOfRangeFindings: aiResult.outOfRangeFindings,
            comparisonNotes: aiResult.comparisonNotes,
            limitations: aiResult.limitations,
            suggestedEvaluationPoints: aiResult.suggestedEvaluationPoints,
            disclaimer: aiResult.disclaimer,
            createdAt: new Date().toISOString(),
          };
          state.examAnalyses.unshift(item);
          state.auditLogs.unshift({
            id: generateId('aud'),
            timestamp: item.createdAt,
            actorId: actor.sub,
            actorName: actor.name,
            actorRole: actor.role,
            action: 'AI_EXAM_ANALYSIS',
            targetType: 'exam_ai',
            targetId: item.id,
            summary: `Análise auxiliar de exame (${item.examType}) gerada para ${patient.fullName}.`,
          });
          return item;
        });

        res.status(201).json({ analysis: record });
      } catch (err) {
        const errorObj = err as Error & { statusCode?: number };
        res.status(errorObj.statusCode || 500).json({
          error: errorObj.message || 'Erro ao analisar exame com IA.',
        });
      }
    },
  );

  app.post(
    '/api/ai/transcribe-consultation',
    requireStaffAuth,
    requireStaffRoles(CLINICAL_ROLES),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const consentDocumented = Boolean(req.body?.consentDocumented);
      const patientId = cleanStr(req.body?.patientId, 64);
      const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
      const audioMimeType = cleanStr(req.body?.audioMimeType, 60) || 'audio/webm';
      const manualTranscript = cleanStr(req.body?.manualTranscript, 12000);

      if (!consentDocumented) {
        res.status(400).json({
          error: 'É obrigatório registrar o consentimento do paciente antes da gravação/transcrição.',
        });
        return;
      }
      if (!audioBase64 && !manualTranscript) {
        res.status(400).json({ error: 'Envie o áudio gravado ou o texto da transcrição.' });
        return;
      }
      if (audioBase64.length > 12_000_000) {
        res.status(400).json({ error: 'Áudio excede o limite máximo suportado nesta requisição.' });
        return;
      }

      try {
        const result = await runConsultationTranscription({
          audioBase64: audioBase64 || undefined,
          audioMimeType: audioBase64 ? audioMimeType : undefined,
          manualTranscript,
        });

        const { ipAddress, userAgent } = extractRequestMeta(req);
        await mutateDatabase((state) => {
          const now = new Date().toISOString();
          if (patientId) {
            const patient = state.patients.find((p) => p.id === patientId);
            if (patient) {
              recordAutomaticLgpdConsent(state, {
                patient,
                scopes: ['coleta_dados_cadastrais', 'dados_sensiveis_saude', 'teleatendimento_ia'],
                channel: 'prontuario_ia',
                collectedBy: actor.name,
                actorId: actor.sub,
                actorName: actor.name,
                actorRole: actor.role,
                purpose:
                  'Gravação e transcrição assistida por inteligência artificial para estruturação de prontuário clínico (SOAP).',
                ipAddress,
                userAgent,
                timestamp: now,
              });
            }
          }
          state.auditLogs.unshift({
            id: generateId('aud'),
            timestamp: now,
            actorId: actor.sub,
            actorName: actor.name,
            actorRole: actor.role,
            action: 'AI_CONSULTATION_SOAP',
            targetType: 'medical_record',
            targetId: patientId || 'draft',
            patientId: patientId || undefined,
            legalBasis: 'Consentimento Específico e Tutela da Saúde (Art. 11, I e II, f LGPD)',
            ipAddress,
            summary: `Transcrição com consentimento e rascunho SOAP gerados por ${actor.name} (aguardando revisão profissional).`,
          });
        });

        res.json(result);
      } catch (err) {
        const errorObj = err as Error & { statusCode?: number };
        res.status(errorObj.statusCode || 500).json({
          error: errorObj.message || 'Erro ao transcrever e estruturar consulta.',
        });
      }
    },
  );

  // 5. Dental Odontogram & Treatment Plans
  app.get(
    '/api/admin/patients/:id/odontogram',
    requireStaffAuth,
    requireStaffRoles(['developer', 'owner', 'doctor', 'dentist']),
    (req: AuthReq, res: Response) => {
      const patientId = cleanStr(req.params.id, 64);
      const db = readDatabase();
      const pat = db.patients.find((p) => p.id === patientId);
      if (!pat) {
        res.status(404).json({ error: 'Paciente não encontrado.' });
        return;
      }
      const existing = db.odontograms.find((o) => o.patientId === patientId);
      const odontogram: DentalOdontogram = existing || {
        patientId,
        teeth: {},
        treatments: [],
        updatedAt: new Date().toISOString(),
        updatedBy: '',
      };
      res.json({ odontogram });
    },
  );

  app.put(
    '/api/admin/patients/:id/odontogram',
    requireStaffAuth,
    requireStaffRoles(['developer', 'owner', 'doctor', 'dentist']),
    async (req: AuthReq, res: Response) => {
      const patientId = cleanStr(req.params.id, 64);
      const actor = req.authUser!;
      const rawTeeth = (req.body?.teeth && typeof req.body.teeth === 'object' ? req.body.teeth : {}) as Record<
        string,
        { condition?: string; notes?: string }
      >;
      const rawTreatments = Array.isArray(req.body?.treatments) ? req.body.treatments : [];

      const teeth: DentalOdontogram['teeth'] = {};
      for (const [k, v] of Object.entries(rawTeeth)) {
        const toothNum = Number(k);
        if (!Number.isInteger(toothNum) || toothNum < 11 || toothNum > 48) continue;
        const cond = v?.condition as ToothCondition;
        if (!VALID_TOOTH_CONDITIONS.includes(cond)) continue;
        teeth[toothNum] = {
          condition: cond,
          notes: cleanStr(v?.notes, 200) || undefined,
        };
      }

      const treatments: DentalTreatmentItem[] = rawTreatments.slice(0, 100).map((t: unknown) => {
        const item = (t || {}) as Record<string, unknown>;
        const status =
          item.status === 'em_andamento' || item.status === 'concluido'
            ? item.status
            : 'planejado';
        return {
          id: cleanStr(item.id, 64) || generateId('trt'),
          toothNumber: cleanNum(item.toothNumber, 11, 48) || 11,
          procedure: cleanStr(item.procedure, 140) || 'Avaliação odontológica',
          valueCents: Math.max(0, Math.round(cleanNum(item.valueCents, 0, 10_000_000) || 0)),
          status,
          date: cleanStr(item.date, 16) || new Date().toISOString().slice(0, 10),
          notes: cleanStr(item.notes, 200) || undefined,
        };
      });

      const outcome = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === patientId);
        if (!pat) return { status: 404 as const, error: 'Paciente não encontrado.' };

        const now = new Date().toISOString();
        const next: DentalOdontogram = {
          patientId,
          teeth,
          treatments,
          updatedAt: now,
          updatedBy: actor.name,
        };
        const idx = db.odontograms.findIndex((o) => o.patientId === patientId);
        if (idx >= 0) db.odontograms[idx] = next;
        else db.odontograms.push(next);

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'ODONTOGRAM_UPDATE',
          targetType: 'odontogram',
          targetId: patientId,
          summary: `Odontograma e plano odontológico de ${pat.fullName} atualizados por ${actor.name}.`,
        });

        return { status: 200 as const, data: next };
      });
      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ odontogram: outcome.data });
    },
  );

  // 6. Clinical Documents & Prescriptions PDF (validated professional registration required)
  app.get(
    '/api/admin/patients/:id/documents',
    requireStaffAuth,
    requireStaffRoles(CLINICAL_ROLES),
    (req: AuthReq, res: Response) => {
      const patientId = cleanStr(req.params.id, 64);
      const db = readDatabase();
      const documents = db.clinicalDocuments
        .filter((d) => d.patientId === patientId)
        .sort((a, b) => b.signedAt.localeCompare(a.signedAt));
      res.json({ documents });
    },
  );

  app.post(
    '/api/admin/documents',
    requireStaffAuth,
    requireStaffRoles(CLINICAL_ROLES),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const patientId = cleanStr(req.body?.patientId, 64);
      const docType = cleanStr(req.body?.type, 60) as ClinicalDocumentType;
      const title = cleanStr(req.body?.title, 140);
      const content = cleanStr(req.body?.content, 6000);
      const releasedToPatient = Boolean(req.body?.releasedToPatient);

      if (!patientId || !VALID_DOC_TYPES.includes(docType) || content.length < 5) {
        res.status(400).json({ error: 'Paciente, tipo de documento e conteúdo são obrigatórios.' });
        return;
      }

      const outcome = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === patientId);
        if (!pat) return { status: 404 as const, error: 'Paciente não encontrado.' };

        const staffMember = db.staff.find((s) => s.id === actor.sub);
        const registerStr =
          staffMember?.crm ||
          actor.crm ||
          db.siteConfig.technicalDirectorRegister ||
          '';
        const regStatus = staffMember?.registrationStatus || 'validado';

        if (regStatus !== 'validado' || !registerStr.trim()) {
          return {
            status: 403 as const,
            error:
              'Emissão bloqueada: o registro profissional (CRM/CRO) precisa estar preenchido e validado na aba Equipe & Acessos.',
          };
        }

        const now = new Date().toISOString();
        const verificationCode = `DOC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const doc: ClinicalDocument = {
          id: generateId('doc'),
          patientId: pat.id,
          patientName: pat.fullName,
          doctorId: actor.sub,
          doctorName: actor.name,
          doctorRegister: staffMember?.councilUf
            ? `${registerStr}/${staffMember.councilUf}`
            : registerStr,
          doctorSpecialty: staffMember?.specialty || actor.specialty || 'Clínica Integrada',
          type: docType,
          title: title || docType,
          content,
          releasedToPatient,
          signedAt: now,
          verificationCode,
        };
        db.clinicalDocuments.unshift(doc);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'CLINICAL_DOCUMENT_ISSUE',
          targetType: 'document',
          targetId: doc.id,
          summary: `${doc.type} emitido (${doc.verificationCode}) para ${pat.fullName} por ${actor.name}.`,
        });
        return { status: 201 as const, data: doc };
      });
      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ document: outcome.data });
    },
  );

  // 7. Clinic Finance & Payments (NO SaaS subscriptions — clinic operations only)
  app.get(
    '/api/admin/financial',
    requireStaffAuth,
    requireStaffRoles(ADMIN_OPS_ROLES),
    (req: AuthReq, res: Response) => {
      const db = readDatabase();
      const unitId = cleanStr(req.query.unitId, 64);
      let list = db.financialTransactions.slice();
      if (unitId && unitId !== 'all') {
        list = list.filter((t) => t.unitId === unitId);
      }
      list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

      const revenuePaid = list
        .filter((t) => t.kind === 'receita' && t.status === 'pago')
        .reduce((acc, t) => acc + t.amountCents, 0);
      const revenuePending = list
        .filter((t) => t.kind === 'receita' && t.status === 'pendente')
        .reduce((acc, t) => acc + t.amountCents, 0);
      const expensesPaid = list
        .filter((t) => t.kind === 'despesa' && t.status === 'pago')
        .reduce((acc, t) => acc + t.amountCents, 0);

      res.json({
        transactions: list,
        summary: {
          revenuePaidCents: revenuePaid,
          revenuePendingCents: revenuePending,
          expensesPaidCents: expensesPaid,
          netBalanceCents: revenuePaid - expensesPaid,
        },
      });
    },
  );

  app.post(
    '/api/admin/financial',
    requireStaffAuth,
    requireStaffRoles(ADMIN_OPS_ROLES),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const kind: FinancialEntryKind = req.body?.kind === 'despesa' ? 'despesa' : 'receita';
      const description = cleanStr(req.body?.description, 160);
      const category = cleanStr(req.body?.category, 80) || (kind === 'receita' ? 'Consulta' : 'Operacional');
      const amountCents = Math.round(cleanNum(req.body?.amountCents, 1, 100_000_000) || 0);
      const method = cleanStr(req.body?.method, 40) as PaymentMethod;
      const status = cleanStr(req.body?.status, 24) as FinancialStatus;
      const patientId = cleanStr(req.body?.patientId, 64) || undefined;
      const doctorId = cleanStr(req.body?.doctorId, 64) || undefined;
      const unitId = cleanStr(req.body?.unitId, 64) || undefined;
      const date = cleanStr(req.body?.date, 16) || new Date().toISOString().slice(0, 10);

      if (description.length < 2 || amountCents <= 0 || !VALID_PAYMENT_METHODS.includes(method)) {
        res.status(400).json({ error: 'Descrição, valor positivo e forma de pagamento são obrigatórios.' });
        return;
      }

      const item = await mutateDatabase((db) => {
        const pat = patientId ? db.patients.find((p) => p.id === patientId) : undefined;
        const doc = doctorId ? db.staff.find((s) => s.id === doctorId) : undefined;
        const unit = unitId ? db.units.find((u) => u.id === unitId) : undefined;
        const now = new Date().toISOString();
        const tx = {
          id: generateId('fin'),
          kind,
          description,
          category,
          amountCents,
          method,
          status: VALID_FIN_STATUSES.includes(status) ? status : 'pendente',
          patientId: pat?.id,
          patientName: pat?.fullName,
          doctorId: doc?.id,
          doctorName: doc?.name,
          unitId: unit?.id,
          unitName: unit?.name,
          date,
          createdAt: now,
          updatedAt: now,
        };
        db.financialTransactions.unshift(tx);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'FINANCIAL_CREATE',
          targetType: 'financial',
          targetId: tx.id,
          summary: `Lançamento ${tx.kind} (${tx.description}) de R$ ${(tx.amountCents / 100).toFixed(2)} criado.`,
        });
        return tx;
      });
      res.status(201).json({ transaction: item });
    },
  );

  app.patch(
    '/api/admin/financial/:id/status',
    requireStaffAuth,
    requireStaffRoles(ADMIN_OPS_ROLES),
    async (req: AuthReq, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const nextStatus = cleanStr(req.body?.status, 24) as FinancialStatus;
      if (!VALID_FIN_STATUSES.includes(nextStatus)) {
        res.status(400).json({ error: 'Status financeiro inválido.' });
        return;
      }
      const actor = req.authUser!;
      const outcome = await mutateDatabase((db) => {
        const tx = db.financialTransactions.find((t) => t.id === id);
        if (!tx) return { status: 404 as const, error: 'Lançamento não encontrado.' };
        tx.status = nextStatus;
        tx.updatedAt = new Date().toISOString();
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: tx.updatedAt,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'FINANCIAL_STATUS_CHANGE',
          targetType: 'financial',
          targetId: tx.id,
          summary: `Status financeiro "${tx.description}" alterado para ${nextStatus}.`,
        });
        return { status: 200 as const, data: tx };
      });
      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ transaction: outcome.data });
    },
  );

  // 8. Internal Team Chat
  app.get(
    '/api/admin/chat',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    (req: AuthReq, res: Response) => {
      const channel = cleanStr(req.query.channel, 40);
      const db = readDatabase();
      let messages = db.chatMessages.slice();
      if (channel && channel !== 'Todos') {
        messages = messages.filter((m) => m.channel === channel);
      }
      res.json({ messages: messages.slice(0, 120) });
    },
  );

  app.post(
    '/api/admin/chat',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const channel =
        req.body?.channel === 'Recepção' ||
        req.body?.channel === 'Corpo Clínico' ||
        req.body?.channel === 'Administração'
          ? req.body.channel
          : 'Geral';
      const content = cleanStr(req.body?.content, 1000);
      if (!content) {
        res.status(400).json({ error: 'Digite uma mensagem.' });
        return;
      }

      const msg: InternalChatMessage = await mutateDatabase((db) => {
        const item: InternalChatMessage = {
          id: generateId('cht'),
          channel,
          senderId: actor.sub,
          senderName: actor.name,
          senderRole: actor.role,
          content,
          createdAt: new Date().toISOString(),
        };
        db.chatMessages.push(item);
        return item;
      });
      res.status(201).json({ message: msg });
    },
  );

  // 9. WhatsApp Central & Automations
  app.get(
    '/api/admin/whatsapp',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    (_req: AuthReq, res: Response) => {
      const db = readDatabase();
      res.json({
        templates: db.whatsappTemplates,
        logs: db.whatsappLogs.slice(0, 80),
      });
    },
  );

  app.put(
    '/api/admin/whatsapp/templates',
    requireStaffAuth,
    requireStaffRoles(['developer', 'owner', 'manager']),
    async (req: AuthReq, res: Response) => {
      const rawTemplates = Array.isArray(req.body?.templates) ? req.body.templates : [];
      const sanitized = rawTemplates
        .slice(0, 20)
        .map((t: unknown) => {
          const item = (t || {}) as Record<string, unknown>;
          return {
            id: cleanStr(item.id, 64) || generateId('tpl'),
            name: cleanStr(item.name, 80) || 'Modelo',
            category:
              item.category === 'Confirmação' ||
              item.category === 'Lembrete' ||
              item.category === 'Pagamento' ||
              item.category === 'Pós-consulta'
                ? item.category
                : 'Atendimento',
            body: cleanStr(item.body, 800),
          };
        })
        .filter((t: { body: string }) => t.body.length > 0);

      const updated = await mutateDatabase((db) => {
        db.whatsappTemplates = sanitized;
        return db.whatsappTemplates;
      });
      res.json({ templates: updated });
    },
  );

  app.post(
    '/api/admin/whatsapp/send',
    requireStaffAuth,
    requireStaffRoles(ALL_STAFF_ROLES),
    async (req: AuthReq, res: Response) => {
      const actor = req.authUser!;
      const patientId = cleanStr(req.body?.patientId, 64) || undefined;
      const recipientName = cleanStr(req.body?.recipientName, 120);
      const recipientPhone = cleanStr(req.body?.recipientPhone, 32);
      const templateName = cleanStr(req.body?.templateName, 80) || 'Mensagem Direta';
      const message = cleanStr(req.body?.message, 1000);

      const digits = normalizeDigits(recipientPhone);
      if (digits.length < 10 || !message) {
        res.status(400).json({ error: 'Telefone com DDD e mensagem são obrigatórios.' });
        return;
      }
      const e164 = digits.length <= 11 ? `55${digits}` : digits;
      const waMeUrl = `https://wa.me/${e164}?text=${encodeURIComponent(message)}`;
      const log = await mutateDatabase((db) => {
        const entry = {
          id: generateId('wa'),
          patientId,
          recipientName: recipientName || recipientPhone,
          recipientPhone,
          templateName,
          message,
          status: 'link_manual' as const,
          detail: 'Link de atendimento direto via WhatsApp gerado e registrado.',
          sentBy: actor.name,
          sentAt: new Date().toISOString(),
        };
        db.whatsappLogs.unshift(entry);
        return entry;
      });
      res.status(201).json({ log, waMeUrl });
    },
  );

  app.get(
    '/api/admin/automations',
    requireStaffAuth,
    requireStaffRoles(['developer', 'owner', 'manager']),
    (_req: AuthReq, res: Response) => {
      const db = readDatabase();
      res.json({
        automations: db.automations,
      });
    },
  );

  app.put(
    '/api/admin/automations',
    requireStaffAuth,
    requireStaffRoles(['developer', 'owner', 'manager']),
    async (req: AuthReq, res: Response) => {
      const body = req.body || {};
      const updated = await mutateDatabase((db) => {
        db.automations = {
          appointmentConfirmation: Boolean(body.appointmentConfirmation),
          reminders24h: Boolean(body.reminders24h),
          waitlistAutoNotify: Boolean(body.waitlistAutoNotify),
          returnNotices: Boolean(body.returnNotices),
          postConsultFollowUp: Boolean(body.postConsultFollowUp),
          pendingPaymentAlerts: Boolean(body.pendingPaymentAlerts),
          birthdayGreetingsWithConsent: Boolean(body.birthdayGreetingsWithConsent),
          internalAdminAlerts: Boolean(body.internalAdminAlerts),
        };
        return db.automations;
      });
      res.json({ automations: updated });
    },
  );

  // 10. Patient Individual Portal (/api/patient-portal/*)
  app.post('/api/patient-portal/login', (req: Request, res: Response) => {
    const protocolCode = cleanStr(req.body?.protocolCode, 32).toUpperCase();
    const contact = cleanStr(req.body?.contact, 160);
    const birthDate = cleanStr(req.body?.birthDate, 16);

    if (!protocolCode || !contact || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      res.status(400).json({
        error: 'Informe seu protocolo individual (PAC-...), e-mail ou telefone e data de nascimento.',
      });
      return;
    }

    const db = readDatabase();
    const contactEmail = contact.toLowerCase();
    const contactDigits = normalizeDigits(contact);

    const pat = db.patients.find((p) => {
      if ((p.protocolCode || '').toUpperCase() !== protocolCode) return false;
      if (p.birthDate !== birthDate) return false;
      const emailMatch = p.email && p.email.toLowerCase() === contactEmail;
      const phoneMatch =
        contactDigits.length >= 8 && normalizeDigits(p.phone) === contactDigits;
      return Boolean(emailMatch || phoneMatch);
    });

    if (!pat || !pat.protocolCode) {
      res.status(401).json({ error: 'Dados não conferem com o cadastro individual do paciente.' });
      return;
    }

    const token = signPatientToken({
      patientId: pat.id,
      protocolCode: pat.protocolCode,
      fullName: pat.fullName,
    });

    res.json({
      token,
      patient: {
        id: pat.id,
        protocolCode: pat.protocolCode,
        fullName: pat.fullName,
        email: pat.email,
        phone: pat.phone,
        whatsapp: pat.whatsapp || pat.phone,
        address: pat.address,
        birthDate: pat.birthDate,
        insurance: pat.insurance,
      },
    });
  });

  app.get('/api/patient-portal/me', requirePatientAuth, (req: AuthReq, res: Response) => {
    const patientId = req.patientSession!.patientId;
    const db = readDatabase();
    const pat = db.patients.find((p) => p.id === patientId);
    if (!pat) {
      res.status(404).json({ error: 'Paciente não encontrado.' });
      return;
    }

    const appointments = db.appointments
      .filter((a) => a.patientId === patientId)
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    const careRequests = db.careRequests
      .filter((c) => c.patientId === patientId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const documents = db.clinicalDocuments
      .filter((d) => d.patientId === patientId && d.releasedToPatient)
      .sort((a, b) => b.signedAt.localeCompare(a.signedAt));
    const examAnalyses = db.examAnalyses
      .filter((e) => e.patientId === patientId)
      .map(({ id, examType, fileName, extractedSummary, createdAt }) => ({
        id,
        examType,
        fileName,
        extractedSummary,
        createdAt,
      }));
    const payments = db.financialTransactions
      .filter((t) => t.patientId === patientId && t.kind === 'receita')
      .sort((a, b) => b.date.localeCompare(a.date));

    const lgpdConsents = db.lgpdConsents.filter((c) => c.patientId === patientId);

    res.json({
      clinic: {
        clinicName: db.siteConfig.clinicName,
        tradeName: db.siteConfig.tradeName,
        phone: db.siteConfig.phone,
        address: db.siteConfig.address,
        documentFooterText: db.siteConfig.documentFooterText,
      },
      patient: {
        id: pat.id,
        protocolCode: pat.protocolCode,
        fullName: pat.fullName,
        email: pat.email,
        phone: pat.phone,
        whatsapp: pat.whatsapp || pat.phone,
        address: pat.address,
        birthDate: pat.birthDate,
        insurance: pat.insurance,
        consentAcceptedAt: pat.consentAcceptedAt,
        lgpdConsentStatus:
          pat.lgpdConsentStatus ||
          (pat.consentAcceptedAt || lgpdConsents.some((c) => c.status === 'ativo')
            ? 'ativo'
            : 'pendente'),
        lgpdTermVersion: pat.lgpdTermVersion || db.lgpdPolicy?.termVersion,
        lgpdSensitiveHealthConsent: pat.lgpdSensitiveHealthConsent ?? Boolean(pat.consentAcceptedAt),
        lgpdCommunicationsConsent: pat.lgpdCommunicationsConsent ?? false,
      },
      lgpdPolicy: db.lgpdPolicy,
      lgpdConsents,
      appointments,
      careRequests,
      documents,
      examAnalyses,
      payments,
    });
  });

  app.patch(
    '/api/patient-portal/me',
    requirePatientAuth,
    async (req: AuthReq, res: Response) => {
      const patientId = req.patientSession!.patientId;
      const phone = cleanStr(req.body?.phone, 32);
      const whatsapp = cleanStr(req.body?.whatsapp, 32);
      const email = cleanStr(req.body?.email, 160).toLowerCase();
      const address = cleanStr(req.body?.address, 240);

      const updated = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === patientId);
        if (!pat) return null;
        if (phone && normalizeDigits(phone).length >= 10) pat.phone = phone;
        if (whatsapp) pat.whatsapp = whatsapp;
        if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) pat.email = email;
        if (address !== undefined) pat.address = address;
        pat.updatedAt = new Date().toISOString();
        return pat;
      });
      if (!updated) {
        res.status(404).json({ error: 'Paciente não encontrado.' });
        return;
      }
      res.json({ ok: true });
    },
  );

  app.post(
    '/api/patient-portal/reschedule-request',
    requirePatientAuth,
    async (req: AuthReq, res: Response) => {
      const patientId = req.patientSession!.patientId;
      const specialty = cleanStr(req.body?.specialty, 120) || 'Reagendamento';
      const preferredDate = cleanStr(req.body?.preferredDate, 16);
      const notes = cleanStr(req.body?.notes, 500) || 'Solicitação de reagendamento pelo portal do paciente.';

      const outcome = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === patientId);
        if (!pat) return null;
        const now = new Date().toISOString();
        const item = {
          id: generateId('req'),
          protocolCode: generateRequestProtocolCode(db),
          patientId: pat.id,
          patientName: pat.fullName,
          patientPhone: pat.phone,
          patientEmail: pat.email,
          specialty,
          preferredDate: /^\d{4}-\d{2}-\d{2}$/.test(preferredDate) ? preferredDate : undefined,
          preferredPeriod: 'Qualquer horário' as const,
          urgency: 'Rotina' as const,
          notes,
          status: 'pendente' as const,
          createdAt: now,
          updatedAt: now,
        };
        db.careRequests.unshift(item);
        return item;
      });

      if (!outcome) {
        res.status(404).json({ error: 'Paciente não encontrado.' });
        return;
      }
      res.status(201).json({ careRequest: outcome });
    },
  );
}
