import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import type { SessionPayload } from './server/auth.ts';
import {
  createDefaultFloatingButtons,
  ensureDatabase,
  generateId,
  generatePatientProtocolCode,
  generateProtocolCode,
  generateRequestProtocolCode,
  mutateDatabase,
  readDatabase,
} from './server/store.ts';
import { registerExtraRoutes } from './server/routes_extra.ts';
import {
  extractRequestMeta,
  normalizeLgpdScopes,
  recordAutomaticLgpdConsent,
  registerLgpdRoutes,
} from './server/lgpd.ts';
import type {
  AppointmentStatus,
  AppointmentType,
  AuthUser,
  CareRequestStatus,
  LgpdConsentScope,
  MedicalRecord,
  PublicDoctor,
  StaffRole,
  VitalSigns,
} from './src/types.ts';

const CLINICAL_STAFF_ROLES: StaffRole[] = [
  'developer',
  'owner',
  'doctor',
  'dentist',
  'health_pro',
];
const ALL_STAFF_ROLES: StaffRole[] = [
  'developer',
  'owner',
  'manager',
  'doctor',
  'dentist',
  'health_pro',
  'reception',
];

const PORT = Number(process.env.PORT || 3000);
const CLINIC_SLOTS = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
];

const VALID_STATUSES: AppointmentStatus[] = [
  'agendado',
  'confirmado',
  'aguardando',
  'em_atendimento',
  'concluido',
  'cancelado',
  'falta',
];

const VALID_TYPES: AppointmentType[] = [
  'Primeira Consulta',
  'Retorno',
  'Exame',
  'Urgência',
];

const VALID_REQUEST_STATUSES: CareRequestStatus[] = [
  'pendente',
  'em_analise',
  'agendado',
  'concluido',
  'cancelado',
];

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
}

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

function isValidDateStr(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidTimeStr(value: string): boolean {
  return /^\d{2}:\d{2}$/.test(value);
}

function isValidEmailStr(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 160;
}

function isValidLoginIdentifier(value: string): boolean {
  if (isValidEmailStr(value)) return true;
  return /^[a-zA-Z0-9._-]{3,64}$/.test(value);
}

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }
  const db = readDatabase();
  const staff = db.staff.find((s) => s.id === payload.sub);
  if (!staff || !staff.active) {
    res.status(401).json({ error: 'Usuário desativado ou não encontrado.' });
    return;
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
      res.status(403).json({
        error: 'Acesso negado. Seu perfil não possui permissão para este recurso.',
      });
      return;
    }
    next();
  };
}

function toAuthUser(payload: SessionPayload): AuthUser {
  return {
    id: payload.sub,
    name: payload.name,
    email: payload.email,
    role: payload.role,
    crm: payload.crm,
    specialty: payload.specialty,
  };
}

async function createApp() {
  ensureDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  // Public Clinic Info & Physicians Directory (zero PII)
  app.get('/api/public/clinic', (_req: Request, res: Response) => {
    const db = readDatabase();
    const doctors: PublicDoctor[] = db.staff
      .filter(
        (s) =>
          (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro') &&
          s.active &&
          s.isPublicDoctor !== false,
      )
      .map((d) => ({
        id: d.id,
        name: d.name,
        specialty:
          d.specialty ||
          (d.role === 'dentist'
            ? 'Odontologia'
            : d.role === 'health_pro'
              ? 'Saúde Integrada'
              : 'Clínica Médica'),
        crm: d.crm || '',
        bio: d.bio || '',
        avatarUrl: d.avatarUrl || '/src/assets/images/doctor_cardiology_portrait_1795791947352.jpg',
        consultationDurationMin: d.consultationDurationMin || 30,
      }));

    const specialties = Array.from(new Set(doctors.map((d) => d.specialty)));
    const cfg = db.siteConfig;

    res.json({
      clinicName: cfg.clinicName,
      address: cfg.address,
      phone: cfg.phone,
      hours: cfg.hours,
      specialties,
      doctors,
      siteConfig: cfg,
    });
  });

  // Public Slot Availability (returns ONLY time + boolean, no patient PII)
  app.get('/api/public/slots', (req: Request, res: Response) => {
    const doctorId = cleanStr(req.query.doctorId, 64);
    const date = cleanStr(req.query.date, 16);
    if (!doctorId || !isValidDateStr(date)) {
      res.status(400).json({ error: 'Parâmetros doctorId e date (YYYY-MM-DD) são obrigatórios.' });
      return;
    }
    const db = readDatabase();
    const doctor = db.staff.find(
      (s) =>
        s.id === doctorId &&
        CLINICAL_STAFF_ROLES.includes(s.role) &&
        s.active &&
        s.isPublicDoctor !== false,
    );
    if (!doctor) {
      res.status(404).json({ error: 'Profissional não encontrado.' });
      return;
    }
    const occupied = new Set(
      db.appointments
        .filter(
          (a) =>
            a.doctorId === doctorId &&
            a.date === date &&
            a.status !== 'cancelado' &&
            a.status !== 'falta',
        )
        .map((a) => a.time),
    );
    res.json({
      date,
      doctorId,
      checkedAt: new Date().toISOString(),
      slots: CLINIC_SLOTS.map((time) => ({
        time,
        available: !occupied.has(time),
      })),
    });
  });

  // Public Appointment Booking
  app.post('/api/public/appointments', async (req: Request, res: Response) => {
    const fullName = cleanStr(req.body?.fullName, 120);
    const phone = cleanStr(req.body?.phone, 32);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const birthDate = cleanStr(req.body?.birthDate, 16);
    const insurance = cleanStr(req.body?.insurance, 80) || 'Particular';
    const doctorId = cleanStr(req.body?.doctorId, 64);
    const date = cleanStr(req.body?.date, 16);
    const time = cleanStr(req.body?.time, 8);
    const type = cleanStr(req.body?.type, 40) as AppointmentType;
    const notes = cleanStr(req.body?.notes, 500);

    if (fullName.length < 3) {
      res.status(400).json({ error: 'Informe seu nome completo.' });
      return;
    }
    if (normalizeDigits(phone).length < 10) {
      res.status(400).json({ error: 'Informe um telefone/WhatsApp válido com DDD.' });
      return;
    }
    if (!isValidEmailStr(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (!isValidDateStr(birthDate)) {
      res.status(400).json({ error: 'Informe uma data de nascimento válida.' });
      return;
    }
    if (!isValidDateStr(date) || !isValidTimeStr(time) || !CLINIC_SLOTS.includes(time)) {
      res.status(400).json({ error: 'Selecione uma data e horário válidos.' });
      return;
    }
    const appointmentType: AppointmentType = VALID_TYPES.includes(type)
      ? type
      : 'Primeira Consulta';
    const lgpdConsentAccepted = Boolean(req.body?.lgpdConsentAccepted);
    const lgpdCommunicationsConsent = Boolean(req.body?.lgpdCommunicationsConsent);
    if (!lgpdConsentAccepted) {
      res.status(400).json({
        error:
          'É obrigatório autorizar o Termo de Consentimento LGPD para coleta de dados e tratamento de saúde.',
      });
      return;
    }
    const { ipAddress, userAgent } = extractRequestMeta(req);

    try {
      const outcome = await mutateDatabase((db) => {
        const doctor = db.staff.find(
          (s) =>
            s.id === doctorId &&
            CLINICAL_STAFF_ROLES.includes(s.role) &&
            s.active &&
            s.isPublicDoctor !== false,
        );
        if (!doctor) {
          return { status: 404 as const, error: 'Profissional selecionado indisponível.' };
        }
        const conflict = db.appointments.some(
          (a) =>
            a.doctorId === doctorId &&
            a.date === date &&
            a.time === time &&
            a.status !== 'cancelado' &&
            a.status !== 'falta',
        );
        if (conflict) {
          return {
            status: 409 as const,
            error: 'Este horário acabou de ser preenchido. Escolha outro horário disponível.',
          };
        }

        const now = new Date().toISOString();
        const phoneDigits = normalizeDigits(phone);
        let patient = db.patients.find(
          (p) =>
            p.email.toLowerCase() === email ||
            (phoneDigits.length >= 10 && normalizeDigits(p.phone) === phoneDigits),
        );

        if (!patient) {
          patient = {
            id: generateId('pat'),
            protocolCode: generatePatientProtocolCode(db),
            fullName,
            cpf: '',
            birthDate,
            phone,
            email,
            address: '',
            insurance,
            emergencyContact: '',
            bloodType: 'Não informado',
            allergies: [],
            chronicConditions: [],
            createdAt: now,
            updatedAt: now,
          };
          db.patients.push(patient);
        } else if (!patient.protocolCode) {
          patient.protocolCode = generatePatientProtocolCode(db);
        }

        const protocolCode = generateProtocolCode(db);
        const apt = {
          id: generateId('apt'),
          protocolCode,
          patientId: patient.id,
          patientNameSnapshot: patient.fullName,
          patientPhoneSnapshot: patient.phone,
          doctorId: doctor.id,
          doctorNameSnapshot: doctor.name,
          specialty: doctor.specialty || 'Clínica Médica',
          date,
          time,
          type: appointmentType,
          status: 'agendado' as AppointmentStatus,
          notes,
          source: 'publico' as const,
          createdAt: now,
          updatedAt: now,
        };
        db.appointments.push(apt);

        const [y, m, d] = date.split('-');
        const brDate = `${d}/${m}/${y}`;
        const notification = {
          id: generateId('ntf'),
          appointmentId: apt.id,
          protocolCode: apt.protocolCode,
          recipientName: patient.fullName,
          recipientEmail: patient.email,
          recipientPhone: patient.phone,
          channel: 'Comprovante Digital',
          subject: `Comprovante de Consulta ${db.siteConfig.clinicName} · Protocolo ${apt.protocolCode}`,
          message: `Olá, ${patient.fullName.split(' ')[0]}! Sua consulta com ${doctor.name} (${apt.specialty}) está registrada para ${brDate} às ${time}. Endereço: ${db.siteConfig.address}. Protocolo do agendamento: ${apt.protocolCode} · Protocolo individual do paciente: ${patient.protocolCode}.`,
          sentAt: now,
        };
        db.notifications.unshift(notification);

        const consentScopes: LgpdConsentScope[] = lgpdCommunicationsConsent
          ? ['coleta_dados_cadastrais', 'dados_sensiveis_saude', 'comunicacoes_clinicas']
          : ['coleta_dados_cadastrais', 'dados_sensiveis_saude'];
        recordAutomaticLgpdConsent(db, {
          patient,
          scopes: consentScopes,
          channel: 'site_publico',
          collectedBy: patient.fullName,
          actorId: patient.id,
          actorName: patient.fullName,
          actorRole: 'patient',
          ipAddress,
          userAgent,
          timestamp: now,
        });

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: 'public-portal',
          actorName: 'Agendamento Online',
          actorRole: 'reception',
          action: 'APPOINTMENT_PUBLIC_CREATE',
          targetType: 'appointment',
          targetId: apt.id,
          patientId: patient.id,
          legalBasis: 'Consentimento do Titular e Tutela da Saúde (Art. 7º, I e Art. 11, II, f LGPD)',
          ipAddress,
          summary: `Agendamento online ${protocolCode} criado para ${date} às ${time} (${doctor.name}) · Paciente ${patient.protocolCode}.`,
        });

        return {
          status: 201 as const,
          data: {
            protocolCode: apt.protocolCode,
            patientProtocol: patient.protocolCode,
            doctorName: apt.doctorNameSnapshot,
            specialty: apt.specialty,
            date: apt.date,
            time: apt.time,
            type: apt.type,
            status: apt.status,
            notification,
          },
        };
      });

      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json(outcome.data);
    } catch {
      res.status(500).json({ error: 'Não foi possível concluir o agendamento.' });
    }
  });

  // Public Care Request (works with or without registered doctors)
  app.post('/api/public/care-requests', async (req: Request, res: Response) => {
    const fullName = cleanStr(req.body?.fullName, 120);
    const phone = cleanStr(req.body?.phone, 32);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const birthDate = cleanStr(req.body?.birthDate, 16);
    const insurance = cleanStr(req.body?.insurance, 80) || 'Particular';
    const specialty = cleanStr(req.body?.specialty, 120) || 'Clínica Geral';
    const preferredDateRaw = cleanStr(req.body?.preferredDate, 16);
    const preferredDate = isValidDateStr(preferredDateRaw) ? preferredDateRaw : undefined;
    const rawPeriod = cleanStr(req.body?.preferredPeriod, 32);
    const preferredPeriod: 'Manhã' | 'Tarde' | 'Qualquer horário' =
      rawPeriod === 'Manhã' || rawPeriod === 'Tarde' ? rawPeriod : 'Qualquer horário';
    const rawUrgency = cleanStr(req.body?.urgency, 24);
    const urgency: 'Rotina' | 'Prioritário' =
      rawUrgency === 'Prioritário' ? 'Prioritário' : 'Rotina';
    const notes = cleanStr(req.body?.notes, 1000);

    if (fullName.length < 3) {
      res.status(400).json({ error: 'Informe seu nome completo.' });
      return;
    }
    if (normalizeDigits(phone).length < 10) {
      res.status(400).json({ error: 'Informe um telefone/WhatsApp válido com DDD.' });
      return;
    }
    if (!isValidEmailStr(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (!isValidDateStr(birthDate)) {
      res.status(400).json({ error: 'Informe uma data de nascimento válida.' });
      return;
    }
    if (notes.length < 5) {
      res.status(400).json({
        error: 'Descreva brevemente o motivo ou sintomas da sua solicitação de atendimento.',
      });
      return;
    }
    const lgpdConsentAccepted = Boolean(req.body?.lgpdConsentAccepted);
    const lgpdCommunicationsConsent = Boolean(req.body?.lgpdCommunicationsConsent);
    if (!lgpdConsentAccepted) {
      res.status(400).json({
        error:
          'É obrigatório autorizar o Termo de Consentimento LGPD para coleta de dados e tratamento de saúde.',
      });
      return;
    }
    const { ipAddress, userAgent } = extractRequestMeta(req);

    try {
      const outcome = await mutateDatabase((db) => {
        const now = new Date().toISOString();
        const phoneDigits = normalizeDigits(phone);
        let patient = db.patients.find(
          (p) =>
            p.email.toLowerCase() === email ||
            (phoneDigits.length >= 10 && normalizeDigits(p.phone) === phoneDigits),
        );

        if (!patient) {
          patient = {
            id: generateId('pat'),
            protocolCode: generatePatientProtocolCode(db),
            fullName,
            cpf: '',
            birthDate,
            phone,
            email,
            address: '',
            insurance,
            emergencyContact: '',
            bloodType: 'Não informado',
            allergies: [],
            chronicConditions: [],
            createdAt: now,
            updatedAt: now,
          };
          db.patients.push(patient);
        } else if (!patient.protocolCode) {
          patient.protocolCode = generatePatientProtocolCode(db);
        }

        const protocolCode = generateRequestProtocolCode(db);
        const careRequest = {
          id: generateId('req'),
          protocolCode,
          patientId: patient.id,
          patientName: patient.fullName,
          patientPhone: patient.phone,
          patientEmail: patient.email,
          specialty,
          preferredDate,
          preferredPeriod,
          urgency,
          notes,
          status: 'pendente' as CareRequestStatus,
          createdAt: now,
          updatedAt: now,
        };
        db.careRequests.unshift(careRequest);

        const notification = {
          id: generateId('ntf'),
          appointmentId: careRequest.id,
          protocolCode: careRequest.protocolCode,
          recipientName: patient.fullName,
          recipientEmail: patient.email,
          recipientPhone: patient.phone,
          channel: 'Comprovante Digital',
          subject: `Solicitação de Atendimento ${db.siteConfig.clinicName} · Protocolo ${careRequest.protocolCode}`,
          message: `Olá, ${patient.fullName.split(' ')[0]}! Sua solicitação de atendimento em ${specialty} (${urgency} · ${preferredPeriod}) foi registrada na fila da recepção. Contato cadastrado: ${patient.phone}. Protocolo da solicitação: ${careRequest.protocolCode} · Protocolo individual do paciente: ${patient.protocolCode}.`,
          sentAt: now,
        };
        db.notifications.unshift(notification);

        const consentScopes: LgpdConsentScope[] = lgpdCommunicationsConsent
          ? ['coleta_dados_cadastrais', 'dados_sensiveis_saude', 'comunicacoes_clinicas']
          : ['coleta_dados_cadastrais', 'dados_sensiveis_saude'];
        recordAutomaticLgpdConsent(db, {
          patient,
          scopes: consentScopes,
          channel: 'site_publico',
          collectedBy: patient.fullName,
          actorId: patient.id,
          actorName: patient.fullName,
          actorRole: 'patient',
          ipAddress,
          userAgent,
          timestamp: now,
        });

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: 'public-portal',
          actorName: 'Solicitação Online',
          actorRole: 'reception',
          action: 'CARE_REQUEST_PUBLIC_CREATE',
          targetType: 'care_request',
          targetId: careRequest.id,
          patientId: patient.id,
          legalBasis: 'Consentimento do Titular e Tutela da Saúde (Art. 7º, I e Art. 11, II, f LGPD)',
          ipAddress,
          summary: `Solicitação de atendimento ${protocolCode} recebida para ${patient.fullName} (${patient.protocolCode} · ${specialty} · ${urgency}).`,
        });

        return {
          status: 201 as const,
          data: {
            protocolCode: careRequest.protocolCode,
            patientProtocol: patient.protocolCode,
            specialty: careRequest.specialty,
            preferredDate: careRequest.preferredDate,
            preferredPeriod: careRequest.preferredPeriod,
            urgency: careRequest.urgency,
            status: careRequest.status,
            notification,
          },
        };
      });

      res.status(201).json(outcome.data);
    } catch {
      res.status(500).json({ error: 'Não foi possível registrar a solicitação de atendimento.' });
    }
  });

  // Public Self-Service Protocol Lookup (supports both appointments MP-* and care requests SOL-*)
  app.post('/api/public/appointments/lookup', (req: Request, res: Response) => {
    const protocolCode = cleanStr(req.body?.protocolCode, 32).toUpperCase();
    const contact = cleanStr(req.body?.contact, 160);
    if (!protocolCode || !contact) {
      res.status(400).json({ error: 'Informe o código de protocolo e seu e-mail ou telefone.' });
      return;
    }

    const db = readDatabase();
    const contactEmail = contact.toLowerCase();
    const contactDigits = normalizeDigits(contact);

    const apt = db.appointments.find((a) => a.protocolCode.toUpperCase() === protocolCode);
    if (apt) {
      const patient = db.patients.find((p) => p.id === apt.patientId);
      const emailMatches = patient && patient.email.toLowerCase() === contactEmail;
      const phoneMatches =
        contactDigits.length >= 8 &&
        ((patient && normalizeDigits(patient.phone) === contactDigits) ||
          normalizeDigits(apt.patientPhoneSnapshot) === contactDigits);

      if (!emailMatches && !phoneMatches) {
        res.status(404).json({ error: 'Protocolo não localizado com os dados informados.' });
        return;
      }

      res.json({
        kind: 'appointment',
        protocolCode: apt.protocolCode,
        patientProtocol: patient?.protocolCode,
        patientFirstName: apt.patientNameSnapshot.split(' ')[0],
        doctorName: apt.doctorNameSnapshot,
        specialty: apt.specialty,
        date: apt.date,
        time: apt.time,
        type: apt.type,
        status: apt.status,
      });
      return;
    }

    const careReq = db.careRequests.find((c) => c.protocolCode.toUpperCase() === protocolCode);
    if (careReq) {
      const patient = db.patients.find((p) => p.id === careReq.patientId);
      const emailMatches = careReq.patientEmail.toLowerCase() === contactEmail;
      const phoneMatches =
        contactDigits.length >= 8 && normalizeDigits(careReq.patientPhone) === contactDigits;

      if (!emailMatches && !phoneMatches) {
        res.status(404).json({ error: 'Protocolo não localizado com os dados informados.' });
        return;
      }

      res.json({
        kind: 'care_request',
        protocolCode: careReq.protocolCode,
        patientProtocol: patient?.protocolCode,
        patientFirstName: careReq.patientName.split(' ')[0],
        doctorName: 'Triagem da Equipe Clínica',
        specialty: careReq.specialty,
        date: careReq.preferredDate || careReq.createdAt.slice(0, 10),
        time: careReq.preferredPeriod,
        type: `Solicitação (${careReq.urgency})`,
        status: careReq.status,
      });
      return;
    }

    const patByProtocol = db.patients.find(
      (p) => (p.protocolCode || '').toUpperCase() === protocolCode,
    );
    if (patByProtocol) {
      const emailMatches = patByProtocol.email.toLowerCase() === contactEmail;
      const phoneMatches =
        contactDigits.length >= 8 && normalizeDigits(patByProtocol.phone) === contactDigits;
      if (!emailMatches && !phoneMatches) {
        res.status(404).json({ error: 'Protocolo não localizado com os dados informados.' });
        return;
      }
      const latestApt = db.appointments
        .filter((a) => a.patientId === patByProtocol.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (latestApt) {
        res.json({
          kind: 'appointment',
          protocolCode: latestApt.protocolCode,
          patientProtocol: patByProtocol.protocolCode,
          patientFirstName: patByProtocol.fullName.split(' ')[0],
          doctorName: latestApt.doctorNameSnapshot,
          specialty: latestApt.specialty,
          date: latestApt.date,
          time: latestApt.time,
          type: latestApt.type,
          status: latestApt.status,
        });
        return;
      }
      const latestReq = db.careRequests
        .filter((c) => c.patientId === patByProtocol.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (latestReq) {
        res.json({
          kind: 'care_request',
          protocolCode: latestReq.protocolCode,
          patientProtocol: patByProtocol.protocolCode,
          patientFirstName: patByProtocol.fullName.split(' ')[0],
          doctorName: 'Triagem da Equipe Clínica',
          specialty: latestReq.specialty,
          date: latestReq.preferredDate || latestReq.createdAt.slice(0, 10),
          time: latestReq.preferredPeriod,
          type: `Solicitação (${latestReq.urgency})`,
          status: latestReq.status,
        });
        return;
      }
    }

    res.status(404).json({ error: 'Protocolo não localizado com os dados informados.' });
  });

  app.post('/api/public/appointments/cancel', async (req: Request, res: Response) => {
    const protocolCode = cleanStr(req.body?.protocolCode, 32).toUpperCase();
    const contact = cleanStr(req.body?.contact, 160);
    if (!protocolCode || !contact) {
      res.status(400).json({ error: 'Informe o protocolo e o contato cadastrado.' });
      return;
    }

    const outcome = await mutateDatabase((db) => {
      const contactEmail = contact.toLowerCase();
      const contactDigits = normalizeDigits(contact);

      const apt = db.appointments.find((a) => a.protocolCode.toUpperCase() === protocolCode);
      if (apt) {
        const patient = db.patients.find((p) => p.id === apt.patientId);
        const emailMatches = patient && patient.email.toLowerCase() === contactEmail;
        const phoneMatches =
          contactDigits.length >= 8 &&
          ((patient && normalizeDigits(patient.phone) === contactDigits) ||
            normalizeDigits(apt.patientPhoneSnapshot) === contactDigits);

        if (!emailMatches && !phoneMatches) {
          return { status: 404 as const, error: 'Protocolo não encontrado.' };
        }
        if (apt.status === 'concluido' || apt.status === 'cancelado') {
          return { status: 400 as const, error: 'Este agendamento não pode mais ser cancelado.' };
        }

        const now = new Date().toISOString();
        apt.status = 'cancelado';
        apt.updatedAt = now;
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: 'public-portal',
          actorName: 'Cancelamento pelo Paciente',
          actorRole: 'reception',
          action: 'APPOINTMENT_PUBLIC_CANCEL',
          targetType: 'appointment',
          targetId: apt.id,
          summary: `Agendamento ${apt.protocolCode} cancelado via portal do paciente.`,
        });
        return { status: 200 as const, data: { protocolCode: apt.protocolCode, status: apt.status } };
      }

      const careReq = db.careRequests.find((c) => c.protocolCode.toUpperCase() === protocolCode);
      if (careReq) {
        const emailMatches = careReq.patientEmail.toLowerCase() === contactEmail;
        const phoneMatches =
          contactDigits.length >= 8 && normalizeDigits(careReq.patientPhone) === contactDigits;

        if (!emailMatches && !phoneMatches) {
          return { status: 404 as const, error: 'Protocolo não encontrado.' };
        }
        if (careReq.status === 'concluido' || careReq.status === 'cancelado') {
          return { status: 400 as const, error: 'Esta solicitação não pode mais ser cancelada.' };
        }

        const now = new Date().toISOString();
        careReq.status = 'cancelado';
        careReq.updatedAt = now;
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: 'public-portal',
          actorName: 'Cancelamento pelo Paciente',
          actorRole: 'reception',
          action: 'CARE_REQUEST_PUBLIC_CANCEL',
          targetType: 'care_request',
          targetId: careReq.id,
          summary: `Solicitação de atendimento ${careReq.protocolCode} cancelada pelo paciente.`,
        });
        return {
          status: 200 as const,
          data: { protocolCode: careReq.protocolCode, status: careReq.status },
        };
      }

      return { status: 404 as const, error: 'Protocolo não encontrado.' };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.data);
  });

  // Auth Status (checks only if initial admin needs to be created — zero env vars)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const db = readDatabase();
    res.json({
      needsInitialSetup: db.staff.length === 0,
    });
  });

  // First-Run Initial Admin Setup (strictly disabled once at least 1 staff exists)
  app.post('/api/auth/setup', async (req: Request, res: Response) => {
    const name = cleanStr(req.body?.name, 120) || 'Administrador Principal';
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidLoginIdentifier(email) || password.length < 6) {
      res.status(400).json({
        error: 'Informe um login/e-mail válido e senha com pelo menos 6 caracteres.',
      });
      return;
    }

    const outcome = await mutateDatabase((db) => {
      if (db.staff.length > 0) {
        return {
          status: 403 as const,
          error: 'O sistema já possui um administrador configurado. Faça login normalmente.',
        };
      }
      const now = new Date().toISOString();
      const devId = generateId('dev');
      const member = {
        id: devId,
        name,
        email,
        role: 'developer' as StaffRole,
        specialty: 'Administração & Sistema',
        active: true,
        passwordHash: hashPassword(password),
        createdAt: now,
      };
      db.staff.push(member);
      db.auditLogs.unshift({
        id: generateId('aud'),
        timestamp: now,
        actorId: devId,
        actorName: name,
        actorRole: 'developer',
        action: 'AUTH_INITIAL_SETUP',
        targetType: 'staff',
        targetId: devId,
        summary: `Conta administrativa inicial criada por ${name} (${email}).`,
      });
      return { status: 201 as const, member };
    });

    if (outcome.status !== 201) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    const staff = outcome.member;
    const payload: Omit<SessionPayload, 'exp'> = {
      sub: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      specialty: staff.specialty,
    };
    const token = signSessionToken(payload);
    res.status(201).json({
      token,
      user: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        specialty: staff.specialty,
      },
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!password || !isValidLoginIdentifier(email)) {
      res.status(401).json({ error: 'Login ou senha inválidos.' });
      return;
    }

    const db = readDatabase();
    const staff = db.staff.find(
      (s) => s.email.toLowerCase() === email && s.active && s.passwordHash.length > 0,
    );
    if (!staff || !verifyPassword(password, staff.passwordHash)) {
      res.status(401).json({ error: 'Login ou senha incorretos.' });
      return;
    }

    const payload: Omit<SessionPayload, 'exp'> = {
      sub: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      crm: staff.crm,
      specialty: staff.specialty,
    };
    const token = signSessionToken(payload);

    await mutateDatabase((state) => {
      state.auditLogs.unshift({
        id: generateId('aud'),
        timestamp: new Date().toISOString(),
        actorId: staff.id,
        actorName: staff.name,
        actorRole: staff.role,
        action: 'AUTH_LOGIN',
        targetType: 'auth',
        targetId: staff.id,
        summary: `Acesso ao painel por ${staff.name} (${staff.role}).`,
      });
    });

    res.json({
      token,
      user: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        crm: staff.crm,
        specialty: staff.specialty,
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: toAuthUser(req.authUser!) });
  });

  // Protected Admin/Clinical Routes
  app.get(
    '/api/admin/dashboard',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const today = new Date().toISOString().slice(0, 10);
      const user = req.authUser!;

      const visibleAppointments =
        user.role === 'doctor' || user.role === 'dentist' || user.role === 'health_pro'
          ? db.appointments.filter((a) => a.doctorId === user.sub)
          : db.appointments;

      const todayAppointments = visibleAppointments.filter((a) => a.date === today);
      const waitingCount = todayAppointments.filter((a) => a.status === 'aguardando').length;
      const completedToday = todayAppointments.filter((a) => a.status === 'concluido').length;
      const confirmedToday = todayAppointments.filter(
        (a) => a.status === 'confirmado' || a.status === 'agendado',
      ).length;

      const canSeeRecordCount = CLINICAL_STAFF_ROLES.includes(user.role);

      res.json({
        todayDate: today,
        metrics: {
          todayTotal: todayAppointments.length,
          waitingCount,
          completedToday,
          confirmedToday,
          totalPatients: db.patients.length,
          totalRecords: canSeeRecordCount ? db.medicalRecords.length : null,
          pendingRequests: db.careRequests.filter(
            (r) => r.status === 'pendente' || r.status === 'em_analise',
          ).length,
        },
      });
    },
  );

  // Care Requests Queue (Admin/Reception/Clinical)
  app.get(
    '/api/admin/care-requests',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const sorted = db.careRequests
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ careRequests: sorted });
    },
  );

  app.patch(
    '/api/admin/care-requests/:id/status',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const nextStatus = cleanStr(req.body?.status, 32) as CareRequestStatus;
      if (!VALID_REQUEST_STATUSES.includes(nextStatus)) {
        res.status(400).json({ error: 'Status de solicitação inválido.' });
        return;
      }

      const actor = req.authUser!;
      const outcome = await mutateDatabase((db) => {
        const careReq = db.careRequests.find((c) => c.id === id);
        if (!careReq) return { status: 404 as const, error: 'Solicitação não encontrada.' };
        const prev = careReq.status;
        careReq.status = nextStatus;
        careReq.updatedAt = new Date().toISOString();
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: careReq.updatedAt,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'CARE_REQUEST_STATUS_CHANGE',
          targetType: 'care_request',
          targetId: careReq.id,
          summary: `Solicitação ${careReq.protocolCode} alterada de ${prev} para ${nextStatus}.`,
        });
        return { status: 200 as const, data: careReq };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ careRequest: outcome.data });
    },
  );

  // Recent confirmation notifications & online booking feed
  app.get(
    '/api/admin/notifications',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      res.json({ notifications: db.notifications.slice(0, 30) });
    },
  );

  // Active clinical professionals directory for staff dropdowns (accessible to all authenticated staff)
  app.get(
    '/api/admin/doctors',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const doctors = db.staff
        .filter(
          (s) =>
            (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro') && s.active,
        )
        .map((d) => ({
          id: d.id,
          name: d.name,
          role: d.role,
          specialty: d.specialty || 'Clínica Médica',
          crm: d.crm || '',
          consultationDurationMin: d.consultationDurationMin || 30,
        }));
      res.json({ doctors });
    },
  );

  // Appointments Management
  app.get(
    '/api/admin/appointments',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const user = req.authUser!;
      const dateFilter = cleanStr(req.query.date, 16);
      const doctorFilter = cleanStr(req.query.doctorId, 64);
      const statusFilter = cleanStr(req.query.status, 32);
      const unitFilter = cleanStr(req.query.unitId, 64);
      const search = cleanStr(req.query.q, 100).toLowerCase();

      let list = db.appointments.slice();

      if (user.role === 'doctor' || user.role === 'dentist' || user.role === 'health_pro') {
        list = list.filter((a) => a.doctorId === user.sub || doctorFilter === 'all');
      } else if (doctorFilter && doctorFilter !== 'all') {
        list = list.filter((a) => a.doctorId === doctorFilter);
      }

      if (dateFilter) {
        list = list.filter((a) => a.date === dateFilter);
      }
      if (statusFilter && statusFilter !== 'all') {
        list = list.filter((a) => a.status === statusFilter);
      }
      if (unitFilter && unitFilter !== 'all') {
        list = list.filter((a) => a.unitId === unitFilter);
      }
      if (search) {
        list = list.filter(
          (a) =>
            a.patientNameSnapshot.toLowerCase().includes(search) ||
            a.protocolCode.toLowerCase().includes(search) ||
            a.doctorNameSnapshot.toLowerCase().includes(search),
        );
      }

      list.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
      res.json({ appointments: list });
    },
  );

  app.post(
    '/api/admin/appointments',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const patientId = cleanStr(req.body?.patientId, 64);
      const doctorId = cleanStr(req.body?.doctorId, 64);
      const unitId = cleanStr(req.body?.unitId, 64) || undefined;
      const date = cleanStr(req.body?.date, 16);
      const time = cleanStr(req.body?.time, 8);
      const type = cleanStr(req.body?.type, 40) as AppointmentType;
      const notes = cleanStr(req.body?.notes, 500);
      const isOverbook = Boolean(req.body?.isOverbook);
      const durationMin = cleanNum(req.body?.durationMin, 10, 180) || 30;

      if (!patientId || !doctorId || !isValidDateStr(date) || !isValidTimeStr(time)) {
        res.status(400).json({ error: 'Paciente, profissional, data e horário são obrigatórios.' });
        return;
      }

      const actor = req.authUser!;
      const outcome = await mutateDatabase((db) => {
        const patient = db.patients.find((p) => p.id === patientId);
        if (!patient) return { status: 404 as const, error: 'Paciente não encontrado.' };
        const doctor = db.staff.find(
          (s) =>
            s.id === doctorId &&
            (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro') &&
            s.active,
        );
        if (!doctor) return { status: 404 as const, error: 'Profissional não encontrado.' };
        const unit = unitId ? db.units.find((u) => u.id === unitId) : undefined;

        const conflict = db.appointments.some(
          (a) =>
            a.doctorId === doctorId &&
            a.date === date &&
            a.time === time &&
            a.status !== 'cancelado' &&
            a.status !== 'falta',
        );
        if (conflict && !isOverbook) {
          return {
            status: 409 as const,
            error: 'Já existe um agendamento ativo neste horário (marque Encaixe para sobrepor).',
          };
        }

        const now = new Date().toISOString();
        const apt = {
          id: generateId('apt'),
          protocolCode: generateProtocolCode(db),
          patientId: patient.id,
          patientNameSnapshot: patient.fullName,
          patientPhoneSnapshot: patient.phone,
          doctorId: doctor.id,
          doctorNameSnapshot: doctor.name,
          specialty: doctor.specialty || 'Clínica Médica',
          unitId: unit?.id,
          unitNameSnapshot: unit?.name,
          date,
          time,
          durationMin,
          isOverbook,
          type: VALID_TYPES.includes(type) ? type : 'Primeira Consulta',
          status: 'confirmado' as AppointmentStatus,
          notes,
          source: 'recepcao' as const,
          createdAt: now,
          updatedAt: now,
        };
        db.appointments.push(apt);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'APPOINTMENT_CREATE',
          targetType: 'appointment',
          targetId: apt.id,
          summary: `Agendamento ${apt.protocolCode} criado para ${patient.fullName} com ${doctor.name} em ${date} ${time}.`,
        });
        return { status: 201 as const, data: apt };
      });

      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ appointment: outcome.data });
    },
  );

  app.patch(
    '/api/admin/appointments/:id/status',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const nextStatus = cleanStr(req.body?.status, 32) as AppointmentStatus;
      if (!VALID_STATUSES.includes(nextStatus)) {
        res.status(400).json({ error: 'Status de agendamento inválido.' });
        return;
      }

      const actor = req.authUser!;
      const outcome = await mutateDatabase((db) => {
        const apt = db.appointments.find((a) => a.id === id);
        if (!apt) return { status: 404 as const, error: 'Agendamento não encontrado.' };

        const prev = apt.status;
        apt.status = nextStatus;
        apt.updatedAt = new Date().toISOString();
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: apt.updatedAt,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'APPOINTMENT_STATUS_CHANGE',
          targetType: 'appointment',
          targetId: apt.id,
          summary: `Status do agendamento ${apt.protocolCode} alterado de ${prev} para ${nextStatus}.`,
        });
        return { status: 200 as const, data: apt };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ appointment: outcome.data });
    },
  );

  app.put(
    '/api/admin/appointments/:id',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const doctorId = cleanStr(req.body?.doctorId, 64);
      const unitId = cleanStr(req.body?.unitId, 64) || undefined;
      const date = cleanStr(req.body?.date, 16);
      const time = cleanStr(req.body?.time, 8);
      const type = cleanStr(req.body?.type, 40) as AppointmentType;
      const status = cleanStr(req.body?.status, 32) as AppointmentStatus;
      const notes = cleanStr(req.body?.notes, 500);
      const isOverbook = Boolean(req.body?.isOverbook);
      const durationMin = cleanNum(req.body?.durationMin, 10, 180) || 30;

      if (!doctorId || !isValidDateStr(date) || !isValidTimeStr(time)) {
        res.status(400).json({ error: 'Profissional, data e horário válidos são obrigatórios.' });
        return;
      }
      if (status && !VALID_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Status de agendamento inválido.' });
        return;
      }

      const actor = req.authUser!;
      const outcome = await mutateDatabase((db) => {
        const apt = db.appointments.find((a) => a.id === id);
        if (!apt) return { status: 404 as const, error: 'Agendamento não encontrado.' };

        const doctor = db.staff.find(
          (s) =>
            s.id === doctorId &&
            (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro') &&
            s.active,
        );
        if (!doctor) return { status: 404 as const, error: 'Profissional ativo não encontrado.' };

        const unit = unitId ? db.units.find((u) => u.id === unitId) : undefined;
        const nextStatus = status || apt.status;
        const isInactiveStatus = nextStatus === 'cancelado' || nextStatus === 'falta';

        if (!isInactiveStatus && !isOverbook) {
          const conflict = db.appointments.some(
            (a) =>
              a.id !== id &&
              a.doctorId === doctorId &&
              a.date === date &&
              a.time === time &&
              a.status !== 'cancelado' &&
              a.status !== 'falta',
          );
          if (conflict) {
            return {
              status: 409 as const,
              error: 'Já existe outro agendamento neste horário (marque Encaixe para sobrepor).',
            };
          }
        }

        const now = new Date().toISOString();
        apt.doctorId = doctor.id;
        apt.doctorNameSnapshot = doctor.name;
        apt.specialty = doctor.specialty || 'Clínica Médica';
        apt.unitId = unit?.id;
        apt.unitNameSnapshot = unit?.name;
        apt.date = date;
        apt.time = time;
        apt.durationMin = durationMin;
        apt.isOverbook = isOverbook;
        if (VALID_TYPES.includes(type)) apt.type = type;
        apt.status = nextStatus;
        apt.notes = notes;
        apt.updatedAt = now;

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'APPOINTMENT_UPDATE',
          targetType: 'appointment',
          targetId: apt.id,
          patientId: apt.patientId,
          summary: `Agendamento ${apt.protocolCode} (${apt.patientNameSnapshot}) atualizado para ${date} ${time} com ${doctor.name} · Status: ${apt.status}.`,
        });

        return { status: 200 as const, data: apt };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ appointment: outcome.data });
    },
  );

  // Patients Directory (Reception & Manager see demographics; Clinical fields gated for Clinical staff)
  app.get(
    '/api/admin/patients',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const user = req.authUser!;
      const search = cleanStr(req.query.q, 100).toLowerCase();

      let list = db.patients.slice();
      if (search) {
        list = list.filter(
          (p) =>
            p.fullName.toLowerCase().includes(search) ||
            (p.protocolCode || '').toLowerCase().includes(search) ||
            p.cpf.toLowerCase().includes(search) ||
            p.email.toLowerCase().includes(search) ||
            p.phone.toLowerCase().includes(search),
        );
      }
      list.sort((a, b) => a.fullName.localeCompare(b.fullName));

      const canViewClinical = CLINICAL_STAFF_ROLES.includes(user.role);

      const sanitized = list.map((p) => {
        if (!canViewClinical) {
          return {
            ...p,
            allergies: [],
            medicationsInUse: [],
            chronicConditions: [],
            medicalHistory: undefined,
            dentalHistory: undefined,
            bloodType: 'Sigilo médico',
          };
        }
        return p;
      });

      res.json({ patients: sanitized });
    },
  );

  app.post(
    '/api/admin/patients',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const fullName = cleanStr(req.body?.fullName, 120);
      const cpf = cleanStr(req.body?.cpf, 20);
      const rg = cleanStr(req.body?.rg, 24);
      const birthDate = cleanStr(req.body?.birthDate, 16);
      const rawSex = cleanStr(req.body?.sex, 24);
      const sex: 'Feminino' | 'Masculino' | 'Outro' | 'Não informado' =
        rawSex === 'Feminino' || rawSex === 'Masculino' || rawSex === 'Outro'
          ? rawSex
          : 'Não informado';
      const phone = cleanStr(req.body?.phone, 32);
      const whatsapp = cleanStr(req.body?.whatsapp, 32) || phone;
      const email = cleanStr(req.body?.email, 160).toLowerCase();
      const address = cleanStr(req.body?.address, 240);
      const legalGuardian = cleanStr(req.body?.legalGuardian, 120);
      const insurance = cleanStr(req.body?.insurance, 80) || 'Particular';
      const cardNumber = cleanStr(req.body?.cardNumber, 60);
      const emergencyContact = cleanStr(req.body?.emergencyContact, 120);
      const notes = cleanStr(req.body?.notes, 1000);

      if (fullName.length < 3 || !isValidDateStr(birthDate) || normalizeDigits(phone).length < 10) {
        res.status(400).json({ error: 'Nome completo, data de nascimento e telefone são obrigatórios.' });
        return;
      }

      const canEditClinical = CLINICAL_STAFF_ROLES.includes(actor.role);
      const bloodType = canEditClinical
        ? cleanStr(req.body?.bloodType, 16) || 'Não informado'
        : 'Não informado';
      const allergies =
        canEditClinical && Array.isArray(req.body?.allergies)
          ? req.body.allergies.slice(0, 20).map((s: unknown) => cleanStr(s, 80)).filter(Boolean)
          : [];
      const medicationsInUse =
        canEditClinical && Array.isArray(req.body?.medicationsInUse)
          ? req.body.medicationsInUse
              .slice(0, 25)
              .map((s: unknown) => cleanStr(s, 100))
              .filter(Boolean)
          : [];
      const chronicConditions =
        canEditClinical && Array.isArray(req.body?.chronicConditions)
          ? req.body.chronicConditions.slice(0, 20).map((s: unknown) => cleanStr(s, 100)).filter(Boolean)
          : [];
      const medicalHistory = canEditClinical ? cleanStr(req.body?.medicalHistory, 2000) : '';
      const dentalHistory = canEditClinical ? cleanStr(req.body?.dentalHistory, 2000) : '';

      const lgpdConsentAccepted = Boolean(req.body?.lgpdConsentAccepted);
      const lgpdSensitiveHealthConsent = req.body?.lgpdSensitiveHealthConsent !== false;
      const lgpdCommunicationsConsent = Boolean(req.body?.lgpdCommunicationsConsent);
      const { ipAddress, userAgent } = extractRequestMeta(req);

      const created = await mutateDatabase((db) => {
        const now = new Date().toISOString();
        const pat = {
          id: generateId('pat'),
          protocolCode: generatePatientProtocolCode(db),
          fullName,
          cpf,
          rg: rg || undefined,
          birthDate,
          sex,
          phone,
          whatsapp,
          email,
          address,
          legalGuardian: legalGuardian || undefined,
          insurance,
          cardNumber: cardNumber || undefined,
          emergencyContact,
          bloodType,
          allergies,
          medicationsInUse,
          chronicConditions,
          medicalHistory: medicalHistory || undefined,
          dentalHistory: dentalHistory || undefined,
          notes: notes || undefined,
          attachments: [],
          lgpdConsentStatus: (lgpdConsentAccepted ? 'ativo' : 'pendente') as
            | 'ativo'
            | 'pendente'
            | 'revogado',
          lgpdSensitiveHealthConsent: lgpdConsentAccepted ? lgpdSensitiveHealthConsent : false,
          lgpdCommunicationsConsent: lgpdConsentAccepted ? lgpdCommunicationsConsent : false,
          createdAt: now,
          updatedAt: now,
        };
        db.patients.push(pat);

        if (lgpdConsentAccepted) {
          const scopes = normalizeLgpdScopes(
            lgpdSensitiveHealthConsent
              ? ['coleta_dados_cadastrais', 'dados_sensiveis_saude']
              : ['coleta_dados_cadastrais'],
            lgpdCommunicationsConsent,
          );
          recordAutomaticLgpdConsent(db, {
            patient: pat,
            scopes,
            channel: 'recepcao',
            collectedBy: actor.name,
            actorId: actor.sub,
            actorName: actor.name,
            actorRole: actor.role,
            ipAddress,
            userAgent,
            timestamp: now,
          });
        }

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PATIENT_CREATE',
          targetType: 'patient',
          targetId: pat.id,
          patientId: pat.id,
          legalBasis: lgpdConsentAccepted
            ? 'Consentimento do Titular (Art. 7º, I e Art. 11, I LGPD)'
            : 'Cadastro Administrativo (Consentimento LGPD Pendente)',
          ipAddress,
          summary: `Paciente ${pat.fullName} cadastrado (${pat.protocolCode}) · LGPD: ${pat.lgpdConsentStatus}.`,
        });
        return pat;
      });

      res.status(201).json({ patient: created });
    },
  );

  app.put(
    '/api/admin/patients/:id',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const actor = req.authUser!;
      const canEditClinical = CLINICAL_STAFF_ROLES.includes(actor.role);

      const outcome = await mutateDatabase((db) => {
        const pat = db.patients.find((p) => p.id === id);
        if (!pat) return { status: 404 as const, error: 'Paciente não encontrado.' };

        const fullName = cleanStr(req.body?.fullName, 120);
        const birthDate = cleanStr(req.body?.birthDate, 16);
        const phone = cleanStr(req.body?.phone, 32);
        if (fullName.length < 3 || !isValidDateStr(birthDate) || normalizeDigits(phone).length < 10) {
          return { status: 400 as const, error: 'Nome, data de nascimento e telefone são obrigatórios.' };
        }

        const rawSex = cleanStr(req.body?.sex, 24);
        pat.fullName = fullName;
        pat.cpf = cleanStr(req.body?.cpf, 20);
        pat.rg = cleanStr(req.body?.rg, 24) || undefined;
        pat.birthDate = birthDate;
        pat.sex =
          rawSex === 'Feminino' || rawSex === 'Masculino' || rawSex === 'Outro'
            ? rawSex
            : 'Não informado';
        pat.phone = phone;
        pat.whatsapp = cleanStr(req.body?.whatsapp, 32) || phone;
        pat.email = cleanStr(req.body?.email, 160).toLowerCase();
        pat.address = cleanStr(req.body?.address, 240);
        pat.legalGuardian = cleanStr(req.body?.legalGuardian, 120) || undefined;
        pat.insurance = cleanStr(req.body?.insurance, 80) || 'Particular';
        pat.cardNumber = cleanStr(req.body?.cardNumber, 60) || undefined;
        pat.emergencyContact = cleanStr(req.body?.emergencyContact, 120);
        pat.notes = cleanStr(req.body?.notes, 1000) || undefined;

        if (canEditClinical) {
          if (typeof req.body?.bloodType === 'string') {
            pat.bloodType = cleanStr(req.body.bloodType, 16) || pat.bloodType;
          }
          if (Array.isArray(req.body?.allergies)) {
            pat.allergies = req.body.allergies
              .slice(0, 20)
              .map((s: unknown) => cleanStr(s, 80))
              .filter(Boolean);
          }
          if (Array.isArray(req.body?.medicationsInUse)) {
            pat.medicationsInUse = req.body.medicationsInUse
              .slice(0, 25)
              .map((s: unknown) => cleanStr(s, 100))
              .filter(Boolean);
          }
          if (Array.isArray(req.body?.chronicConditions)) {
            pat.chronicConditions = req.body.chronicConditions
              .slice(0, 20)
              .map((s: unknown) => cleanStr(s, 100))
              .filter(Boolean);
          }
          if (typeof req.body?.medicalHistory === 'string') {
            pat.medicalHistory = cleanStr(req.body.medicalHistory, 2000) || undefined;
          }
          if (typeof req.body?.dentalHistory === 'string') {
            pat.dentalHistory = cleanStr(req.body.dentalHistory, 2000) || undefined;
          }
        }

        pat.updatedAt = new Date().toISOString();
        const { ipAddress, userAgent } = extractRequestMeta(req);
        if (req.body?.lgpdConsentAccepted === true) {
          const lgpdSensitive = req.body?.lgpdSensitiveHealthConsent !== false;
          const lgpdComms = Boolean(req.body?.lgpdCommunicationsConsent);
          const scopes = normalizeLgpdScopes(
            lgpdSensitive
              ? ['coleta_dados_cadastrais', 'dados_sensiveis_saude']
              : ['coleta_dados_cadastrais'],
            lgpdComms,
          );
          recordAutomaticLgpdConsent(db, {
            patient: pat,
            scopes,
            channel: 'recepcao',
            collectedBy: actor.name,
            actorId: actor.sub,
            actorName: actor.name,
            actorRole: actor.role,
            ipAddress,
            userAgent,
            timestamp: pat.updatedAt,
          });
        }
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: pat.updatedAt,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PATIENT_UPDATE',
          targetType: 'patient',
          targetId: pat.id,
          patientId: pat.id,
          legalBasis: 'Execução de Serviços Assistenciais e Atualização Cadastral (Art. 7º e 11 LGPD)',
          ipAddress,
          summary: `Dados de ${pat.fullName} atualizados.`,
        });
        return { status: 200 as const, data: pat };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ patient: outcome.data });
    },
  );

  app.delete(
    '/api/admin/patients/:id',
    requireAuth,
    requireRoles(ALL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const actor = req.authUser!;

      const outcome = await mutateDatabase((db) => {
        const idx = db.patients.findIndex((p) => p.id === id);
        if (idx === -1) return { status: 404 as const, error: 'Paciente não encontrado.' };

        const target = db.patients[idx];
        const removedIds = new Set([
          ...db.appointments.filter((a) => a.patientId === id).map((a) => a.id),
          ...db.careRequests.filter((c) => c.patientId === id).map((c) => c.id),
        ]);

        db.patients.splice(idx, 1);
        db.appointments = db.appointments.filter((a) => a.patientId !== id);
        db.careRequests = db.careRequests.filter((c) => c.patientId !== id);
        db.medicalRecords = db.medicalRecords.filter((r) => r.patientId !== id);
        db.notifications = db.notifications.filter((n) => !removedIds.has(n.appointmentId));

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PATIENT_DELETE',
          targetType: 'patient',
          targetId: target.id,
          summary: `Paciente ${target.fullName} e registros vinculados excluídos por ${actor.name}.`,
        });

        return { status: 200 as const, data: { deletedId: target.id } };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json(outcome.data);
    },
  );

  // Electronic Medical Records (STRICTLY Clinical Staff — 403 for Reception & Manager)
  app.get(
    '/api/admin/patients/:id/records',
    requireAuth,
    requireRoles(CLINICAL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const patientId = cleanStr(req.params.id, 64);
      const actor = req.authUser!;

      const outcome = await mutateDatabase((db) => {
        const patient = db.patients.find((p) => p.id === patientId);
        if (!patient) return { status: 404 as const, error: 'Paciente não encontrado.' };

        const records = db.medicalRecords
          .filter((r) => r.patientId === patientId)
          .sort((a, b) => b.date.localeCompare(a.date) || b.signedAt.localeCompare(a.signedAt));

        const appointments = db.appointments
          .filter((a) => a.patientId === patientId)
          .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

        const { ipAddress } = extractRequestMeta(req);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'EHR_VIEW',
          targetType: 'medical_record',
          targetId: patient.id,
          patientId: patient.id,
          legalBasis: 'Tutela da Saúde — Sigilo Profissional (Art. 11, II, f LGPD)',
          ipAddress,
          summary: `Prontuário e histórico de ${patient.fullName} acessado por ${actor.name}.`,
        });

        return { status: 200 as const, data: { patient, records, appointments } };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json(outcome.data);
    },
  );

  app.post(
    '/api/admin/records',
    requireAuth,
    requireRoles(CLINICAL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const patientId = cleanStr(req.body?.patientId, 64);
      const appointmentId = cleanStr(req.body?.appointmentId, 64) || undefined;
      const status = req.body?.status === 'rascunho' ? 'rascunho' : 'finalizado';
      const chiefComplaint = cleanStr(req.body?.chiefComplaint, 500);
      const hpi = cleanStr(req.body?.hpi, 3000);
      const personalHistory = cleanStr(req.body?.personalHistory, 2000);
      const familyHistory = cleanStr(req.body?.familyHistory, 2000);
      const physicalExam = cleanStr(req.body?.physicalExam, 2000);
      const dentalExam = cleanStr(req.body?.dentalExam, 2000);
      const diagnosis = cleanStr(req.body?.diagnosis, 500);
      const icd10Code = cleanStr(req.body?.icd10Code, 16).toUpperCase();
      const carePlan = cleanStr(req.body?.carePlan, 2500);
      const prescription = cleanStr(req.body?.prescription, 3000);
      const examRequests = cleanStr(req.body?.examRequests, 2000);
      const clinicalNotes = cleanStr(req.body?.clinicalNotes, 3000);
      const rawSoap = (req.body?.soap && typeof req.body.soap === 'object' ? req.body.soap : null) as
        | Record<string, unknown>
        | null;

      if (!patientId || chiefComplaint.length < 3 || (status === 'finalizado' && diagnosis.length < 2)) {
        res.status(400).json({
          error: 'Paciente, queixa principal e avaliação diagnóstica (ao finalizar) são obrigatórios.',
        });
        return;
      }

      const rawVitals = req.body?.vitals || {};
      const vitals: VitalSigns = {
        bpSystolic: cleanNum(rawVitals.bpSystolic, 40, 280),
        bpDiastolic: cleanNum(rawVitals.bpDiastolic, 20, 180),
        heartRate: cleanNum(rawVitals.heartRate, 25, 250),
        tempC: cleanNum(rawVitals.tempC, 32, 43),
        weightKg: cleanNum(rawVitals.weightKg, 1, 350),
        heightCm: cleanNum(rawVitals.heightCm, 30, 250),
        spo2: cleanNum(rawVitals.spo2, 50, 100),
      };

      const outcome = await mutateDatabase((db) => {
        const patient = db.patients.find((p) => p.id === patientId);
        if (!patient) return { status: 404 as const, error: 'Paciente não encontrado.' };

        const now = new Date().toISOString();
        const record: MedicalRecord = {
          id: generateId('rec'),
          patientId,
          appointmentId,
          doctorId: actor.sub,
          doctorNameSnapshot: actor.name,
          doctorCrmSnapshot: actor.crm || 'Diretoria Clínica',
          date: now.slice(0, 10),
          status,
          chiefComplaint,
          hpi,
          personalHistory: personalHistory || undefined,
          familyHistory: familyHistory || undefined,
          physicalExam,
          dentalExam: dentalExam || undefined,
          vitals,
          diagnosis: diagnosis || 'Em avaliação (rascunho)',
          icd10Code,
          carePlan: carePlan || undefined,
          prescription,
          examRequests,
          clinicalNotes,
          soap: rawSoap
            ? {
                subjective: cleanStr(rawSoap.subjective, 3000),
                objective: cleanStr(rawSoap.objective, 3000),
                assessment: cleanStr(rawSoap.assessment, 2000),
                plan: cleanStr(rawSoap.plan, 3000),
              }
            : undefined,
          addendums: [],
          signedAt: now,
          updatedAt: now,
        };
        db.medicalRecords.unshift(record);

        if (appointmentId && status === 'finalizado') {
          const apt = db.appointments.find((a) => a.id === appointmentId && a.patientId === patientId);
          if (apt) {
            apt.status = 'concluido';
            apt.updatedAt = now;
          }
        }

        const { ipAddress } = extractRequestMeta(req);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: status === 'rascunho' ? 'EHR_DRAFT_CREATE' : 'EHR_CREATE',
          targetType: 'medical_record',
          targetId: record.id,
          patientId: patient.id,
          legalBasis: 'Tutela da Saúde e Guarda Legal (Art. 11, II, f LGPD · CFM nº 1.821/2007)',
          ipAddress,
          summary: `${status === 'rascunho' ? 'Rascunho de prontuário' : 'Evolução clínica'} registrado para ${patient.fullName} (${icd10Code || 'Sem CID'}).`,
        });

        return { status: 201 as const, data: record };
      });

      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ record: outcome.data });
    },
  );

  app.put(
    '/api/admin/records/:id',
    requireAuth,
    requireRoles(CLINICAL_STAFF_ROLES),
    async (req: AuthenticatedRequest, res: Response) => {
      const recordId = cleanStr(req.params.id, 64);
      const actor = req.authUser!;

      const outcome = await mutateDatabase((db) => {
        const rec = db.medicalRecords.find((r) => r.id === recordId);
        if (!rec) return { status: 404 as const, error: 'Prontuário não encontrado.' };

        if (
          actor.role !== 'developer' &&
          actor.role !== 'owner' &&
          rec.doctorId !== actor.sub
        ) {
          return {
            status: 403 as const,
            error: 'Somente o profissional responsável ou o proprietário pode aditar este prontuário.',
          };
        }

        const now = new Date().toISOString();
        const isFinalized = (rec.status || 'finalizado') === 'finalizado';

        // If record is already signed/finalized, preserve original clinical fields and append an audited addendum!
        if (isFinalized) {
          const addendumText = cleanStr(
            req.body?.addendumContent || req.body?.clinicalNotes || req.body?.diagnosis,
            3000,
          );
          if (addendumText.length < 3) {
            return {
              status: 400 as const,
              error: 'Registros assinados são imutáveis. Informe o texto do aditamento clínico.',
            };
          }
          if (!Array.isArray(rec.addendums)) rec.addendums = [];
          rec.addendums.push({
            id: generateId('add'),
            authorId: actor.sub,
            authorName: actor.name,
            authorCrm: actor.crm || 'Diretoria Clínica',
            content: addendumText,
            createdAt: now,
          });
          rec.updatedAt = now;

          const { ipAddress } = extractRequestMeta(req);
          db.auditLogs.unshift({
            id: generateId('aud'),
            timestamp: now,
            actorId: actor.sub,
            actorName: actor.name,
            actorRole: actor.role,
            action: 'EHR_ADDENDUM_APPEND',
            targetType: 'medical_record',
            targetId: rec.id,
            patientId: rec.patientId,
            legalBasis: 'Tutela da Saúde e Integridade Documental (Art. 11, II, f LGPD)',
            ipAddress,
            summary: `Aditamento auditável adicionado ao prontuário finalizado ${rec.id} por ${actor.name}.`,
          });
          return { status: 200 as const, data: rec };
        }

        // Draft record can be edited or finalized
        const chiefComplaint = cleanStr(req.body?.chiefComplaint, 500);
        const diagnosis = cleanStr(req.body?.diagnosis, 500);
        const nextStatus = req.body?.status === 'rascunho' ? 'rascunho' : 'finalizado';
        if (chiefComplaint.length < 3 || (nextStatus === 'finalizado' && diagnosis.length < 2)) {
          return { status: 400 as const, error: 'Queixa principal e diagnóstico são obrigatórios.' };
        }

        rec.status = nextStatus;
        rec.chiefComplaint = chiefComplaint;
        rec.hpi = cleanStr(req.body?.hpi, 3000);
        rec.personalHistory = cleanStr(req.body?.personalHistory, 2000) || undefined;
        rec.familyHistory = cleanStr(req.body?.familyHistory, 2000) || undefined;
        rec.physicalExam = cleanStr(req.body?.physicalExam, 2000);
        rec.dentalExam = cleanStr(req.body?.dentalExam, 2000) || undefined;
        rec.diagnosis = diagnosis || rec.diagnosis;
        rec.icd10Code = cleanStr(req.body?.icd10Code, 16).toUpperCase();
        rec.carePlan = cleanStr(req.body?.carePlan, 2500) || undefined;
        rec.prescription = cleanStr(req.body?.prescription, 3000);
        rec.examRequests = cleanStr(req.body?.examRequests, 2000);
        rec.clinicalNotes = cleanStr(req.body?.clinicalNotes, 3000);

        const rawVitals = req.body?.vitals || {};
        rec.vitals = {
          bpSystolic: cleanNum(rawVitals.bpSystolic, 40, 280),
          bpDiastolic: cleanNum(rawVitals.bpDiastolic, 20, 180),
          heartRate: cleanNum(rawVitals.heartRate, 25, 250),
          tempC: cleanNum(rawVitals.tempC, 32, 43),
          weightKg: cleanNum(rawVitals.weightKg, 1, 350),
          heightCm: cleanNum(rawVitals.heightCm, 30, 250),
          spo2: cleanNum(rawVitals.spo2, 50, 100),
        };
        if (nextStatus === 'finalizado') {
          rec.signedAt = now;
        }
        rec.updatedAt = now;

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: nextStatus === 'finalizado' ? 'EHR_FINALIZE' : 'EHR_DRAFT_UPDATE',
          targetType: 'medical_record',
          targetId: rec.id,
          summary: `Rascunho ${rec.id} ${nextStatus === 'finalizado' ? 'assinado e finalizado' : 'atualizado'} por ${actor.name}.`,
        });

        return { status: 200 as const, data: rec };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ record: outcome.data });
    },
  );

  // Staff & RBAC Management (Strictly Developer)
  app.get(
    '/api/admin/staff',
    requireAuth,
    requireRoles(['developer']),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const safeStaff = db.staff.map(({ passwordHash, ...rest }) => ({
        ...rest,
        hasPassword: Boolean(passwordHash),
      }));
      const hasActiveOwner = db.staff.some(
        (s) => s.role === 'owner' && s.active && s.passwordHash.length > 0,
      );
      res.json({ staff: safeStaff, hasActiveOwner });
    },
  );

  app.post(
    '/api/admin/staff',
    requireAuth,
    requireRoles(['developer']),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const name = cleanStr(req.body?.name, 100);
      const email = cleanStr(req.body?.email, 160).toLowerCase();
      const role = cleanStr(req.body?.role, 20) as StaffRole;
      const specialty = cleanStr(req.body?.specialty, 80);
      const crm = cleanStr(req.body?.crm, 40);
      const councilType =
        req.body?.councilType === 'CRO' || req.body?.councilType === 'Outro'
          ? req.body.councilType
          : 'CRM';
      const councilUf = cleanStr(req.body?.councilUf, 4).toUpperCase();
      const rqe = cleanStr(req.body?.rqe, 32);
      const cpf = cleanStr(req.body?.cpf, 20);
      const phone = cleanStr(req.body?.phone, 32);
      const scheduleHours = cleanStr(req.body?.scheduleHours, 120);
      const registrationStatus =
        req.body?.registrationStatus === 'pendente' || req.body?.registrationStatus === 'suspenso'
          ? req.body.registrationStatus
          : 'validado';
      const unitId = cleanStr(req.body?.unitId, 64) || undefined;
      const bio = cleanStr(req.body?.bio, 400);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (name.length < 3 || !isValidLoginIdentifier(email)) {
        res.status(400).json({ error: 'Nome e login/e-mail válido são obrigatórios.' });
        return;
      }
      const CREATABLE_ROLES: StaffRole[] = [
        'owner',
        'manager',
        'doctor',
        'dentist',
        'health_pro',
        'reception',
      ];
      if (!CREATABLE_ROLES.includes(role)) {
        res.status(403).json({
          error: 'Perfil inválido ou protegido. Não é permitido criar outro membro desenvolvedor.',
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'A senha inicial deve ter entre 6 e 128 caracteres.' });
        return;
      }

      const outcome = await mutateDatabase((db) => {

        if (db.staff.some((s) => s.email.toLowerCase() === email)) {
          return { status: 409 as const, error: 'Já existe um membro cadastrado com este login/e-mail.' };
        }
        const now = new Date().toISOString();
        const isClinical = role === 'doctor' || role === 'dentist' || role === 'health_pro';
        const prefix =
          role === 'doctor'
            ? 'doc'
            : role === 'dentist'
              ? 'den'
              : role === 'health_pro'
                ? 'pro'
                : role === 'reception'
                  ? 'recp'
                  : role === 'manager'
                    ? 'mgr'
                    : 'own';
        const member = {
          id: generateId(prefix),
          name,
          email,
          role,
          specialty:
            specialty ||
            (role === 'doctor'
              ? 'Clínica Médica'
              : role === 'dentist'
                ? 'Odontologia'
                : role === 'health_pro'
                  ? 'Saúde Integrada'
                  : undefined),
          crm: crm || undefined,
          councilType: isClinical ? councilType : undefined,
          councilUf: councilUf || undefined,
          rqe: rqe || undefined,
          cpf: cpf || undefined,
          phone: phone || undefined,
          scheduleHours: scheduleHours || undefined,
          registrationStatus: isClinical ? registrationStatus : 'validado',
          unitId,
          bio: bio || undefined,
          avatarUrl:
            role === 'doctor' || role === 'dentist'
              ? '/src/assets/images/doctor_cardiology_portrait_1795791947352.jpg'
              : undefined,
          consultationDurationMin: isClinical ? 30 : undefined,
          isPublicDoctor: isClinical,
          active: true,
          passwordHash: hashPassword(password),
          createdAt: now,
        };
        db.staff.push(member);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'STAFF_CREATE',
          targetType: 'staff',
          targetId: member.id,
          summary: `Novo membro ${member.name} (${member.role}) adicionado à equipe por ${actor.name}.`,
        });
        const { passwordHash: _ph, ...safe } = member;
        return { status: 201 as const, data: { ...safe, hasPassword: true } };
      });

      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ staff: outcome.data });
    },
  );

  app.patch(
    '/api/admin/staff/:id',
    requireAuth,
    requireRoles(['developer']),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const actor = req.authUser!;
      const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      const active = typeof req.body?.active === 'boolean' ? req.body.active : undefined;
      const name = typeof req.body?.name === 'string' ? cleanStr(req.body.name, 100) : '';
      const nextEmail = typeof req.body?.email === 'string' ? cleanStr(req.body.email, 160).toLowerCase() : '';
      const nextRole = typeof req.body?.role === 'string' ? (cleanStr(req.body.role, 20) as StaffRole) : undefined;
      const specialty = typeof req.body?.specialty === 'string' ? cleanStr(req.body.specialty, 80) : undefined;
      const crm = typeof req.body?.crm === 'string' ? cleanStr(req.body.crm, 40) : undefined;
      const councilType =
        req.body?.councilType === 'CRM' ||
        req.body?.councilType === 'CRO' ||
        req.body?.councilType === 'Outro'
          ? req.body.councilType
          : undefined;
      const councilUf =
        typeof req.body?.councilUf === 'string' ? cleanStr(req.body.councilUf, 4).toUpperCase() : undefined;
      const rqe = typeof req.body?.rqe === 'string' ? cleanStr(req.body.rqe, 32) : undefined;
      const cpf = typeof req.body?.cpf === 'string' ? cleanStr(req.body.cpf, 20) : undefined;
      const phone = typeof req.body?.phone === 'string' ? cleanStr(req.body.phone, 32) : undefined;
      const scheduleHours =
        typeof req.body?.scheduleHours === 'string' ? cleanStr(req.body.scheduleHours, 120) : undefined;
      const registrationStatus =
        req.body?.registrationStatus === 'validado' ||
        req.body?.registrationStatus === 'pendente' ||
        req.body?.registrationStatus === 'suspenso'
          ? req.body.registrationStatus
          : undefined;
      const unitId = typeof req.body?.unitId === 'string' ? cleanStr(req.body.unitId, 64) : undefined;
      const bio = typeof req.body?.bio === 'string' ? cleanStr(req.body.bio, 500) : undefined;
      const isPublicDoctor =
        typeof req.body?.isPublicDoctor === 'boolean' ? req.body.isPublicDoctor : undefined;
      const consultationDurationMin = cleanNum(req.body?.consultationDurationMin, 10, 120);

      if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
        res.status(400).json({ error: 'A nova senha deve ter entre 6 e 128 caracteres.' });
        return;
      }
      if (nextEmail && !isValidLoginIdentifier(nextEmail)) {
        res.status(400).json({ error: 'Informe um login ou e-mail válido.' });
        return;
      }

      const outcome = await mutateDatabase((db) => {
        const member = db.staff.find((s) => s.id === id);
        if (!member) return { status: 404 as const, error: 'Membro não encontrado.' };

        if (member.role === 'developer') {
          return {
            status: 403 as const,
            error: 'O membro desenvolvedor é protegido e não pode ser editado.',
          };
        }
        if (actor.role === 'manager' && member.role === 'owner') {
          return {
            status: 403 as const,
            error: 'Gerentes não possuem permissão para editar o Proprietário.',
          };
        }
        const VALID_ASSIGNABLE_ROLES: StaffRole[] = [
          'owner',
          'manager',
          'doctor',
          'dentist',
          'health_pro',
          'reception',
        ];
        if (nextRole) {
          if (nextRole === 'developer') {
            return {
              status: 403 as const,
              error: 'Não é permitido atribuir o perfil desenvolvedor.',
            };
          }
          if (actor.role === 'manager' && nextRole === 'owner') {
            return {
              status: 403 as const,
              error: 'Gerentes não podem promover membros para Proprietário.',
            };
          }
          if (!VALID_ASSIGNABLE_ROLES.includes(nextRole)) {
            return { status: 400 as const, error: 'Perfil inválido.' };
          }
        }

        if (nextEmail && nextEmail !== member.email.toLowerCase()) {
          if (db.staff.some((s) => s.id !== member.id && s.email.toLowerCase() === nextEmail)) {
            return { status: 409 as const, error: 'Este login/e-mail já está em uso.' };
          }
          member.email = nextEmail;
        }

        if (typeof active === 'boolean') {
          if (member.id === actor.sub && !active) {
            return { status: 400 as const, error: 'Você não pode desativar sua própria conta.' };
          }
          member.active = active;
        }
        if (name && name.length >= 3) member.name = name;
        if (nextRole) {
          member.role = nextRole;
          if ((nextRole === 'doctor' || nextRole === 'dentist') && !member.consultationDurationMin) {
            member.consultationDurationMin = 30;
          }
        }
        if (specialty !== undefined) member.specialty = specialty || undefined;
        if (crm !== undefined) member.crm = crm || undefined;
        if (councilType !== undefined) member.councilType = councilType;
        if (councilUf !== undefined) member.councilUf = councilUf || undefined;
        if (rqe !== undefined) member.rqe = rqe || undefined;
        if (cpf !== undefined) member.cpf = cpf || undefined;
        if (phone !== undefined) member.phone = phone || undefined;
        if (scheduleHours !== undefined) member.scheduleHours = scheduleHours || undefined;
        if (registrationStatus !== undefined) member.registrationStatus = registrationStatus;
        if (unitId !== undefined) member.unitId = unitId || undefined;
        if (bio !== undefined) member.bio = bio || undefined;
        if (typeof isPublicDoctor === 'boolean') member.isPublicDoctor = isPublicDoctor;
        if (consultationDurationMin !== undefined) member.consultationDurationMin = consultationDurationMin;
        if (newPassword) member.passwordHash = hashPassword(newPassword);

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'STAFF_UPDATE',
          targetType: 'staff',
          targetId: member.id,
          summary: `Dados/credenciais de ${member.name} atualizados por ${actor.name}.`,
        });
        const { passwordHash: _ph, ...safe } = member;
        return { status: 200 as const, data: { ...safe, hasPassword: Boolean(member.passwordHash) } };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ staff: outcome.data });
    },
  );

  app.delete(
    '/api/admin/staff/:id',
    requireAuth,
    requireRoles(['developer']),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const actor = req.authUser!;

      const outcome = await mutateDatabase((db) => {
        const idx = db.staff.findIndex((s) => s.id === id);
        if (idx === -1) return { status: 404 as const, error: 'Membro não encontrado.' };

        const target = db.staff[idx];
        if (target.id === actor.sub) {
          return { status: 400 as const, error: 'Você não pode excluir sua própria conta.' };
        }
        if (target.role === 'developer') {
          return {
            status: 403 as const,
            error: 'O membro desenvolvedor é protegido e não pode ser excluído.',
          };
        }

        db.staff.splice(idx, 1);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'STAFF_DELETE',
          targetType: 'staff',
          targetId: target.id,
          summary: `Membro ${target.name} (${target.role}) excluído por ${actor.name}.`,
        });

        return { status: 200 as const, data: { deletedId: target.id } };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json(outcome.data);
    },
  );

  // Public Site & White Label Content Management (Strictly Developer)
  app.get(
    '/api/admin/site-config',
    requireAuth,
    requireRoles(['developer']),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      const doctors = db.staff
        .filter((s) => s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro')
        .map(({ passwordHash: _ph, ...rest }) => rest);
      res.json({ siteConfig: db.siteConfig, doctors });
    },
  );

  app.post(
    '/api/admin/public-doctors',
    requireAuth,
    requireRoles(['developer']),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const name = cleanStr(req.body?.name, 100);
      const rawRole = cleanStr(req.body?.role, 20);
      const role: StaffRole =
        rawRole === 'dentist' || rawRole === 'health_pro' ? rawRole : 'doctor';
      const specialty = cleanStr(req.body?.specialty, 80);
      const crm = cleanStr(req.body?.crm, 40);
      const bio = cleanStr(req.body?.bio, 500);
      const isPublicDoctor =
        typeof req.body?.isPublicDoctor === 'boolean' ? req.body.isPublicDoctor : true;
      const consultationDurationMin = cleanNum(req.body?.consultationDurationMin, 10, 120) || 30;
      const providedEmail = cleanStr(req.body?.email, 160).toLowerCase();

      if (name.length < 3) {
        res.status(400).json({ error: 'Informe o nome completo do profissional (mín. 3 caracteres).' });
        return;
      }

      const outcome = await mutateDatabase((db) => {
        const slugBase =
          name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '.')
            .replace(/^\.|\.$/g, '') || 'profissional';
        const loginEmail =
          providedEmail && isValidLoginIdentifier(providedEmail)
            ? providedEmail
            : `${slugBase}.${Date.now().toString(36)}@clinicapro.local`;

        if (db.staff.some((s) => s.email.toLowerCase() === loginEmail)) {
          return { status: 409 as const, error: 'Já existe um membro com este login/e-mail.' };
        }

        const now = new Date().toISOString();
        const prefix = role === 'dentist' ? 'den' : role === 'health_pro' ? 'pro' : 'doc';
        const councilType = role === 'dentist' ? 'CRO' : role === 'health_pro' ? 'Outro' : 'CRM';
        const doctor = {
          id: generateId(prefix),
          name,
          email: loginEmail,
          role,
          specialty:
            specialty ||
            (role === 'dentist'
              ? 'Odontologia'
              : role === 'health_pro'
                ? 'Saúde Integrada'
                : 'Clínica Médica'),
          crm: crm || undefined,
          councilType: councilType as 'CRM' | 'CRO' | 'Outro',
          registrationStatus: 'validado' as const,
          bio: bio || undefined,
          avatarUrl: '/src/assets/images/doctor_cardiology_portrait_1795791947352.jpg',
          consultationDurationMin,
          isPublicDoctor,
          active: true,
          passwordHash: '',
          createdAt: now,
        };
        db.staff.push(doctor);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: now,
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PUBLIC_DOCTOR_CREATE',
          targetType: 'site_config',
          targetId: doctor.id,
          summary: `Profissional ${doctor.name} adicionado ao site público por ${actor.name}.`,
        });
        const { passwordHash: _ph, ...safe } = doctor;
        return { status: 201 as const, data: safe };
      });

      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.status(201).json({ staff: outcome.data });
    },
  );

  app.put(
    '/api/admin/public-doctors/:id',
    requireAuth,
    requireRoles(['developer']),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const actor = req.authUser!;
      const name = typeof req.body?.name === 'string' ? cleanStr(req.body.name, 100) : '';
      const rawRole = typeof req.body?.role === 'string' ? cleanStr(req.body.role, 20) : '';
      const nextRole: StaffRole | undefined =
        rawRole === 'doctor' || rawRole === 'dentist' || rawRole === 'health_pro'
          ? rawRole
          : undefined;
      const specialty = typeof req.body?.specialty === 'string' ? cleanStr(req.body.specialty, 80) : undefined;
      const crm = typeof req.body?.crm === 'string' ? cleanStr(req.body.crm, 40) : undefined;
      const bio = typeof req.body?.bio === 'string' ? cleanStr(req.body.bio, 500) : undefined;
      const isPublicDoctor =
        typeof req.body?.isPublicDoctor === 'boolean' ? req.body.isPublicDoctor : undefined;
      const consultationDurationMin = cleanNum(req.body?.consultationDurationMin, 10, 120);

      const outcome = await mutateDatabase((db) => {
        const doctor = db.staff.find(
          (s) => s.id === id && (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro'),
        );
        if (!doctor) {
          return { status: 404 as const, error: 'Profissional não encontrado.' };
        }
        if (name && name.length >= 3) doctor.name = name;
        if (nextRole) {
          doctor.role = nextRole;
          doctor.councilType = nextRole === 'dentist' ? 'CRO' : nextRole === 'health_pro' ? 'Outro' : 'CRM';
        }
        if (specialty !== undefined) doctor.specialty = specialty;
        if (crm !== undefined) doctor.crm = crm;
        if (bio !== undefined) doctor.bio = bio;
        if (typeof isPublicDoctor === 'boolean') doctor.isPublicDoctor = isPublicDoctor;
        if (consultationDurationMin !== undefined) {
          doctor.consultationDurationMin = consultationDurationMin;
        }
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PUBLIC_DOCTOR_UPDATE',
          targetType: 'site_config',
          targetId: doctor.id,
          summary: `Perfil público de ${doctor.name} atualizado pelo desenvolvedor.`,
        });
        const { passwordHash: _ph, ...safe } = doctor;
        return { status: 200 as const, data: safe };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ staff: outcome.data });
    },
  );

  app.delete(
    '/api/admin/public-doctors/:id',
    requireAuth,
    requireRoles(['developer']),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = cleanStr(req.params.id, 64);
      const actor = req.authUser!;

      const outcome = await mutateDatabase((db) => {
        const idx = db.staff.findIndex(
          (s) => s.id === id && (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro'),
        );
        if (idx === -1) {
          return { status: 404 as const, error: 'Profissional não encontrado.' };
        }
        const target = db.staff[idx];
        db.staff.splice(idx, 1);
        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PUBLIC_DOCTOR_DELETE',
          targetType: 'site_config',
          targetId: target.id,
          summary: `Profissional ${target.name} removido do site público por ${actor.name}.`,
        });
        return { status: 200 as const, data: { deletedId: target.id } };
      });

      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json(outcome.data);
    },
  );

  app.put(
    '/api/admin/site-config',
    requireAuth,
    requireRoles(['developer']),
    async (req: AuthenticatedRequest, res: Response) => {
      const actor = req.authUser!;
      const body = req.body || {};

      const clinicName = cleanStr(body.clinicName, 80);
      const tradeName = cleanStr(body.tradeName, 100);
      const legalName = cleanStr(body.legalName, 140);
      const cnpj = cleanStr(body.cnpj, 32);
      const logoUrl = cleanStr(body.logoUrl, 250000);
      const primaryColor = /^#[0-9a-fA-F]{6}$/.test(cleanStr(body.primaryColor, 16))
        ? cleanStr(body.primaryColor, 16)
        : '';
      const secondaryColor = /^#[0-9a-fA-F]{6}$/.test(cleanStr(body.secondaryColor, 16))
        ? cleanStr(body.secondaryColor, 16)
        : '';
      const email = cleanStr(body.email, 160);
      const website = cleanStr(body.website, 200);
      const technicalDirector = cleanStr(body.technicalDirector, 100);
      const technicalDirectorRegister = cleanStr(body.technicalDirectorRegister, 60);
      const documentFooterText = cleanStr(body.documentFooterText, 240);
      const address = cleanStr(body.address, 200);
      const phone = cleanStr(body.phone, 40);
      const hours = cleanStr(body.hours, 120);
      const heroKicker = cleanStr(body.heroKicker, 140);
      const heroTitle = cleanStr(body.heroTitle, 200);
      const heroDescription = cleanStr(body.heroDescription, 600);
      const specialtiesHeading = cleanStr(body.specialtiesHeading, 160);
      const specialtiesSubheading = cleanStr(body.specialtiesSubheading, 400);
      const facilityKicker = cleanStr(body.facilityKicker, 120);
      const facilityTitle = cleanStr(body.facilityTitle, 180);
      const facilityDescription = cleanStr(body.facilityDescription, 500);
      const doctorsHeading = cleanStr(body.doctorsHeading, 120);
      const doctorsSubheading = cleanStr(body.doctorsSubheading, 300);
      const footerPrivacyNote = cleanStr(body.footerPrivacyNote, 180);

      if (clinicName.length < 2 || heroTitle.length < 5 || address.length < 5) {
        res.status(400).json({
          error: 'Nome da clínica, título principal e endereço são obrigatórios.',
        });
        return;
      }

      const rawMetrics = Array.isArray(body.metrics) ? body.metrics.slice(0, 4) : [];
      const metrics = rawMetrics
        .map((m: unknown) => {
          const item = (m || {}) as Record<string, unknown>;
          return {
            value: cleanStr(item.value, 32),
            label: cleanStr(item.label, 120),
          };
        })
        .filter((m: { value: string; label: string }) => m.value && m.label);

      const rawSpecialties = Array.isArray(body.specialtiesList)
        ? body.specialtiesList.slice(0, 8)
        : [];
      const specialtiesList = rawSpecialties
        .map((s: unknown) => {
          const item = (s || {}) as Record<string, unknown>;
          return {
            title: cleanStr(item.title, 100),
            description: cleanStr(item.description, 260),
          };
        })
        .filter((s: { title: string; description: string }) => s.title && s.description);

      if (specialtiesList.length === 0) {
        res.status(400).json({ error: 'Mantenha ao menos uma especialidade na lista pública.' });
        return;
      }

      const sanitizeSafeExternalUrl = (raw: unknown, fallback: string, mode: 'url' | 'whatsapp' | 'instagram'): string => {
        const val = cleanStr(raw, 400);
        if (!val) return '';
        if (mode === 'whatsapp') {
          if (/^https?:\/\//i.test(val)) return val;
          const digits = val.replace(/\D/g, '');
          if (digits.length >= 10) return digits;
          return fallback;
        }
        if (mode === 'instagram') {
          if (/^https?:\/\//i.test(val)) return val;
          const handle = val.replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
          if (handle) return `https://www.instagram.com/${handle}`;
          return fallback;
        }
        if (/^https?:\/\//i.test(val)) return val;
        return fallback;
      };

      const safeLogoUrl =
        logoUrl && (/^https?:\/\//i.test(logoUrl) || /^data:image\/(png|jpeg|webp);base64,/i.test(logoUrl))
          ? logoUrl
          : '';

      const updated = await mutateDatabase((db) => {
        const current = db.siteConfig;
        const currentFb = current.floatingButtons || createDefaultFloatingButtons();
        const rawFb = (body.floatingButtons && typeof body.floatingButtons === 'object'
          ? body.floatingButtons
          : {}) as Record<string, unknown>;
        const rawWhatsapp = (rawFb.whatsapp && typeof rawFb.whatsapp === 'object'
          ? rawFb.whatsapp
          : {}) as Record<string, unknown>;
        const rawInstagram = (rawFb.instagram && typeof rawFb.instagram === 'object'
          ? rawFb.instagram
          : {}) as Record<string, unknown>;

        const floatingButtons = {
          position: rawFb.position === 'left' ? ('left' as const) : ('right' as const),
          whatsapp: {
            enabled:
              typeof rawWhatsapp.enabled === 'boolean'
                ? rawWhatsapp.enabled
                : currentFb.whatsapp.enabled,
            label: cleanStr(rawWhatsapp.label, 60) || currentFb.whatsapp.label,
            url: sanitizeSafeExternalUrl(rawWhatsapp.url, currentFb.whatsapp.url, 'whatsapp'),
            message:
              typeof rawWhatsapp.message === 'string'
                ? cleanStr(rawWhatsapp.message, 300)
                : currentFb.whatsapp.message || '',
          },
          instagram: {
            enabled:
              typeof rawInstagram.enabled === 'boolean'
                ? rawInstagram.enabled
                : currentFb.instagram.enabled,
            label: cleanStr(rawInstagram.label, 60) || currentFb.instagram.label,
            url: sanitizeSafeExternalUrl(
              rawInstagram.url,
              currentFb.instagram.url,
              'instagram',
            ),
          },
        };

        const resolvedTradeName =
          typeof body.tradeName === 'string'
            ? tradeName && tradeName !== current.tradeName
              ? tradeName
              : clinicName !== current.clinicName && (!tradeName || tradeName === current.tradeName)
                ? clinicName
                : tradeName || clinicName
            : current.tradeName || clinicName;

        db.siteConfig = {
          clinicName,
          tradeName: resolvedTradeName,
          legalName: legalName || current.legalName,
          cnpj: cnpj || current.cnpj,
          logoUrl: typeof body.logoUrl === 'string' ? safeLogoUrl : current.logoUrl,
          primaryColor: primaryColor || current.primaryColor || '#0EA5E9',
          secondaryColor: secondaryColor || current.secondaryColor || '#0284C7',
          email: email || current.email,
          website: website || current.website,
          technicalDirector: technicalDirector || current.technicalDirector,
          technicalDirectorRegister:
            technicalDirectorRegister || current.technicalDirectorRegister,
          documentFooterText: documentFooterText || current.documentFooterText,
          address,
          phone: phone || current.phone,
          hours: hours || current.hours,
          heroKicker: heroKicker || current.heroKicker,
          heroTitle,
          heroDescription: heroDescription || current.heroDescription,
          metrics: metrics.length > 0 ? metrics : current.metrics,
          specialtiesHeading: specialtiesHeading || current.specialtiesHeading,
          specialtiesSubheading: specialtiesSubheading || current.specialtiesSubheading,
          facilityKicker: facilityKicker || current.facilityKicker,
          facilityTitle: facilityTitle || current.facilityTitle,
          facilityDescription: facilityDescription || current.facilityDescription,
          specialtiesList,
          doctorsHeading: doctorsHeading || current.doctorsHeading,
          doctorsSubheading: doctorsSubheading || current.doctorsSubheading,
          footerPrivacyNote: footerPrivacyNote || current.footerPrivacyNote,
          floatingButtons,
        };

        db.auditLogs.unshift({
          id: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: actor.sub,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'PUBLIC_SITE_UPDATE',
          targetType: 'site_config',
          targetId: 'public-site',
          summary: `Dados White Label e site público atualizados por ${actor.name}.`,
        });

        return db.siteConfig;
      });

      res.json({ siteConfig: updated });
    },
  );

  // Audit Log (Developer & Owner)
  app.get(
    '/api/admin/audit-logs',
    requireAuth,
    requireRoles(['developer', 'owner']),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDatabase();
      res.json({ logs: db.auditLogs.slice(0, 150) });
    },
  );

  // Register Clinical AI, Odontogram, Clinical Documents, Finance, Chat, WhatsApp, Units & Patient Portal routes
  registerExtraRoutes(app);
  // Register LGPD Compliance, Consent Management & Legal Audit Trail routes
  registerLgpdRoutes(app);

  // Serve frontend (Vite dev middleware in dev, dist/ in production)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build não encontrado. Execute npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClínicaPro server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
