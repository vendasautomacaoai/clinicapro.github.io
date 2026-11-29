import type {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AuditLogEntry,
  AutomationSettings,
  CareRequest,
  CareRequestStatus,
  ClinicUnit,
  ClinicalDocument,
  ClinicalDocumentType,
  ConfirmationNotification,
  DentalOdontogram,
  ExamAnalysisRecord,
  FinancialStatus,
  FinancialTransaction,
  InternalChatMessage,
  LgpdConsentRecord,
  LgpdConsentScope,
  LgpdPolicyConfig,
  MedicalRecord,
  Patient,
  PatientAttachment,
  PaymentMethod,
  PublicDoctor,
  PublicSiteConfig,
  StaffMember,
  StaffRole,
  WaitingListItem,
  WhatsAppMessageLog,
  WhatsAppTemplate,
} from '../types.ts';

interface StaticStaffMember extends StaffMember {
  passwordHash: string;
}

interface StaticDatabase {
  staff: StaticStaffMember[];
  units: ClinicUnit[];
  patients: Patient[];
  appointments: Appointment[];
  waitingList: WaitingListItem[];
  careRequests: CareRequest[];
  medicalRecords: MedicalRecord[];
  examAnalyses: ExamAnalysisRecord[];
  odontograms: DentalOdontogram[];
  clinicalDocuments: ClinicalDocument[];
  financialTransactions: FinancialTransaction[];
  chatMessages: InternalChatMessage[];
  whatsappTemplates: WhatsAppTemplate[];
  whatsappLogs: WhatsAppMessageLog[];
  automations: AutomationSettings;
  auditLogs: AuditLogEntry[];
  lgpdConsents: LgpdConsentRecord[];
  lgpdPolicy: LgpdPolicyConfig;
  notifications: ConfirmationNotification[];
  siteConfig: PublicSiteConfig;
}

interface StaticStaffSession {
  token: string;
  sub: string;
  role: StaffRole;
  name: string;
  email: string;
  crm?: string;
  specialty?: string;
  exp: number;
}

interface StaticPatientSession {
  token: string;
  patientId: string;
  protocolCode: string;
  exp: number;
}

const DB_KEY = 'clinicapro_static_db_v1';
const STAFF_SESSIONS_KEY = 'clinicapro_static_staff_sessions_v1';
const PATIENT_SESSIONS_KEY = 'clinicapro_static_patient_sessions_v1';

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

const VALID_SCOPES: LgpdConsentScope[] = [
  'coleta_dados_cadastrais',
  'dados_sensiveis_saude',
  'teleatendimento_ia',
  'comunicacoes_clinicas',
];

const ALL_ROLES: StaffRole[] = [
  'developer',
  'owner',
  'manager',
  'doctor',
  'dentist',
  'health_pro',
  'reception',
];

const CLINICAL_ROLES: StaffRole[] = [
  'developer',
  'owner',
  'doctor',
  'dentist',
  'health_pro',
];

function isValidDateStr(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function isValidEmailStr(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
}

function genId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${hex}`;
}

function genProtocol(prefix: 'CP' | 'PAC' | 'SOL' = 'CP'): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}-${hex}`;
}

function cleanStr(val: unknown, max = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function normDigits(val: string): string {
  return val.replace(/\D/g, '');
}

function defaultSiteConfig(): PublicSiteConfig {
  return {
    clinicName: 'ClínicaPro',
    tradeName: 'ClínicaPro',
    legalName: 'ClínicaPro Serviços Médicos e Odontológicos Ltda.',
    cnpj: '',
    logoUrl: '',
    primaryColor: '#0EA5E9',
    secondaryColor: '#0284C7',
    email: 'atendimento@clinicapro.com.br',
    website: 'https://clinicapro.github.io/',
    technicalDirector: '',
    technicalDirectorRegister: '',
    documentFooterText: 'Documento emitido eletronicamente · Sigilo profissional e LGPD',
    address: 'Av. Brigadeiro Luís Antônio, 2840 — Jardins, São Paulo · SP',
    phone: '(11) 3090-4420',
    hours: 'Segunda a Sábado · 07h30 às 20h00',
    heroKicker: 'São Paulo · Jardins · Atendimento Presencial e Preventivo',
    heroTitle: 'Cuidado médico de precisão, do agendamento ao prontuário.',
    heroDescription:
      'A ClínicaPro integra atendimento humanizado por especialistas, agendamento online com confirmação imediata e histórico clínico eletrônico protegido por controle rigoroso de acesso.',
    metrics: [
      { value: '18.400+', label: 'Consultas e acompanhamentos realizados desde 2019' },
      { value: '30 min', label: 'Duração média dedicada por consulta clínica' },
      { value: '100%', label: 'Prontuário eletrônico com sigilo médico e auditoria' },
      { value: '07h30–20h', label: 'Atendimento estendido de segunda a sábado' },
    ],
    specialtiesHeading: 'Especialidades integradas em um único histórico clínico',
    specialtiesSubheading:
      'Cada consulta alimenta de forma segura a linha do tempo do paciente, permitindo que o corpo clínico acompanhe sinais vitais, alergias e prescrições sem perda de contexto.',
    facilityKicker: 'Infraestrutura Clínica · Padrão CFM & LGPD',
    facilityTitle: 'Consultórios preparados para diagnóstico completo na primeira visita',
    facilityDescription:
      'Eletrocardiograma de repouso, dermatoscopia digital e aferição multiparamétrica integrados diretamente ao prontuário eletrônico durante a consulta.',
    specialtiesList: [
      {
        title: '01. Cardiologia Clínica',
        description:
          'Prevenção cardiovascular, controle de hipertensão, arritmias e risco cirúrgico.',
      },
      {
        title: '02. Dermatologia & Prevenção',
        description:
          'Mapeamento corporal de nevos, dermatologia clínica e pequenos procedimentos.',
      },
      {
        title: '03. Clínica Médica & Odontologia',
        description:
          'Acompanhamento longitudinal da saúde médica e odontológica integrada.',
      },
      {
        title: '04. Gestão Segura de Prontuários',
        description:
          'Recepção acessa apenas agenda e cadastro; dados clínicos ficam restritos aos profissionais de saúde.',
      },
    ],
    doctorsHeading: 'Corpo Clínico',
    doctorsSubheading:
      'Escolha o especialista de sua preferência para visualizar os horários disponíveis em tempo real.',
    footerPrivacyNote: 'Dados clínicos sob sigilo médico e LGPD',
    floatingButtons: {
      position: 'right',
      whatsapp: {
        enabled: true,
        label: 'Falar no WhatsApp',
        url: '5511930904420',
        message: 'Olá! Gostaria de informações sobre atendimento na ClínicaPro.',
      },
      instagram: {
        enabled: true,
        label: 'Seguir no Instagram',
        url: 'https://www.instagram.com/',
      },
    },
  };
}

function createInitialDb(): StaticDatabase {
  const now = new Date().toISOString();
  return {
    staff: [],
    units: [],
    patients: [],
    appointments: [],
    waitingList: [],
    careRequests: [],
    medicalRecords: [],
    examAnalyses: [],
    odontograms: [],
    clinicalDocuments: [],
    financialTransactions: [],
    chatMessages: [],
    whatsappTemplates: [
      {
        id: 'tpl-confirmacao',
        name: 'Confirmação de Consulta',
        category: 'Confirmação',
        body: 'Olá {{paciente}}, confirmamos sua consulta com {{profissional}} no dia {{data}} às {{horario}}. Protocolo: {{protocolo}}.',
      },
      {
        id: 'tpl-lembrete',
        name: 'Lembrete de Horário',
        category: 'Lembrete',
        body: 'Olá {{paciente}}, lembramos do seu atendimento amanhã às {{horario}} na {{clinica}}.',
      },
      {
        id: 'tpl-pagamento',
        name: 'Link de Pagamento',
        category: 'Pagamento',
        body: 'Olá {{paciente}}, segue o link para pagamento referente ao seu atendimento na {{clinica}}: {{link}}',
      },
      {
        id: 'tpl-retorno',
        name: 'Acompanhamento Pós-Consulta',
        category: 'Pós-consulta',
        body: 'Olá {{paciente}}, como está sua recuperação após o atendimento? Em caso de dúvidas, fale com nossa recepção.',
      },
    ],
    whatsappLogs: [],
    automations: {
      appointmentConfirmation: true,
      reminders24h: true,
      waitlistAutoNotify: true,
      returnNotices: true,
      postConsultFollowUp: true,
      pendingPaymentAlerts: true,
      birthdayGreetingsWithConsent: false,
      internalAdminAlerts: true,
    },
    auditLogs: [],
    lgpdConsents: [],
    lgpdPolicy: {
      dpoName: 'Encarregado de Dados (DPO)',
      dpoEmail: 'privacidade@clinicapro.com.br',
      termVersion: 'v2026.1',
      retentionYears: 20,
      policySummary:
        'Os dados pessoais e sensíveis de saúde são tratados exclusivamente para prestação de assistência médica e odontológica, gestão de agenda, faturamento e cumprimento de obrigação legal (Lei nº 13.709/2018 e Resolução CFM nº 1.821/2007).',
      updatedAt: now,
    },
    notifications: [],
    siteConfig: defaultSiteConfig(),
  };
}

function readDb(): StaticDatabase {
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (!raw) {
      const init = createInitialDb();
      window.localStorage.setItem(DB_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw) as StaticDatabase;
  } catch {
    return createInitialDb();
  }
}

function writeDb(db: StaticDatabase): void {
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // ignore quota issues gracefully
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(input),
    );
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

async function hashPass(password: string): Promise<string> {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const salt = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const digest = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${digest}`;
}

async function verifyPass(password: string, stored: string): Promise<boolean> {
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = await sha256Hex(`${salt}:${password}`);
  return actual === expected;
}

function createStaffSession(member: StaticStaffMember): StaticStaffSession {
  const token = `st_${genId('tok')}_${genId('s')}`;
  const session: StaticStaffSession = {
    token,
    sub: member.id,
    role: member.role,
    name: member.name,
    email: member.email,
    crm: member.crm,
    specialty: member.specialty,
    exp: Date.now() + 12 * 3600 * 1000,
  };
  try {
    const raw = window.localStorage.getItem(STAFF_SESSIONS_KEY);
    const list: StaticStaffSession[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((s) => s.exp > Date.now()).slice(-15);
    filtered.push(session);
    window.localStorage.setItem(STAFF_SESSIONS_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }
  return session;
}

function getStaffSession(headers: Headers): StaticStaffSession | null {
  const auth = headers.get('Authorization') || headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice('Bearer '.length).trim();
  try {
    const raw = window.localStorage.getItem(STAFF_SESSIONS_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as StaticStaffSession[];
    const match = list.find((s) => s.token === token && s.exp > Date.now());
    return match || null;
  } catch {
    return null;
  }
}

function createPatientSession(patient: Patient): StaticPatientSession {
  const token = `pt_${genId('tok')}_${genId('p')}`;
  const session: StaticPatientSession = {
    token,
    patientId: patient.id,
    protocolCode: patient.protocolCode || '',
    exp: Date.now() + 8 * 3600 * 1000,
  };
  try {
    const raw = window.localStorage.getItem(PATIENT_SESSIONS_KEY);
    const list: StaticPatientSession[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((s) => s.exp > Date.now()).slice(-15);
    filtered.push(session);
    window.localStorage.setItem(PATIENT_SESSIONS_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }
  return session;
}

function getPatientSession(headers: Headers): StaticPatientSession | null {
  const auth = headers.get('Authorization') || headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice('Bearer '.length).trim();
  try {
    const raw = window.localStorage.getItem(PATIENT_SESSIONS_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as StaticPatientSession[];
    return list.find((s) => s.token === token && s.exp > Date.now()) || null;
  } catch {
    return null;
  }
}

function jsonRes(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function normalizeScopes(raw: unknown, includeComms = false): LgpdConsentScope[] {
  const base = Array.isArray(raw)
    ? raw.filter((s): s is LgpdConsentScope => VALID_SCOPES.includes(s as LgpdConsentScope))
    : [];
  const set = new Set<LgpdConsentScope>(
    base.length > 0 ? base : ['coleta_dados_cadastrais', 'dados_sensiveis_saude'],
  );
  if (includeComms) set.add('comunicacoes_clinicas');
  return Array.from(set);
}

function recordLgpd(
  db: StaticDatabase,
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
  },
): LgpdConsentRecord {
  const now = new Date().toISOString();
  const termVersion = db.lgpdPolicy?.termVersion || 'v2026.1';
  const scopes = normalizeScopes(params.scopes);
  const legalBasis =
    params.legalBasis ||
    'Consentimento do Titular e Tutela da Saúde (Art. 7º, I e Art. 11, I e II, f da Lei nº 13.709/2018)';

  const rec: LgpdConsentRecord = {
    id: genId('lgpd'),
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
    ipAddress: 'navegador-local',
    userAgent: navigator.userAgent.slice(0, 120),
    grantedAt: now,
  };
  db.lgpdConsents.unshift(rec);
  params.patient.consentAcceptedAt = now;
  params.patient.lgpdConsentStatus = 'ativo';
  params.patient.lgpdTermVersion = termVersion;
  params.patient.lgpdSensitiveHealthConsent = scopes.includes('dados_sensiveis_saude');
  params.patient.lgpdCommunicationsConsent = scopes.includes('comunicacoes_clinicas');
  params.patient.updatedAt = now;

  db.auditLogs.unshift({
    id: genId('aud'),
    timestamp: now,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: 'LGPD_CONSENT_GRANTED',
    targetType: 'lgpd_consent',
    targetId: rec.id,
    patientId: params.patient.id,
    legalBasis,
    summary: `Consentimento LGPD (${termVersion}) registrado via ${params.channel} para ${params.patient.fullName}.`,
  });
  return rec;
}

function revokeLgpd(
  db: StaticDatabase,
  params: {
    consent?: LgpdConsentRecord;
    patient: Patient;
    reason: string;
    actorId: string;
    actorName: string;
    actorRole: StaffRole | 'patient';
  },
): LgpdConsentRecord | null {
  const now = new Date().toISOString();
  const target =
    params.consent ||
    db.lgpdConsents.find((c) => c.patientId === params.patient.id && c.status === 'ativo');

  if (target) {
    for (const c of db.lgpdConsents) {
      if (
        c.patientId === params.patient.id &&
        c.status === 'ativo' &&
        (!params.consent || c.id === target.id)
      ) {
        c.status = 'revogado';
        c.revokedAt = now;
        c.revocationReason = params.reason;
      }
    }
  }
  const hasActive = db.lgpdConsents.some(
    (c) => c.patientId === params.patient.id && c.status === 'ativo',
  );
  params.patient.lgpdConsentStatus = hasActive ? 'ativo' : 'revogado';
  if (!hasActive) params.patient.lgpdCommunicationsConsent = false;
  params.patient.updatedAt = now;

  db.auditLogs.unshift({
    id: genId('aud'),
    timestamp: now,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: 'LGPD_CONSENT_REVOKED',
    targetType: 'lgpd_consent',
    targetId: target?.id || params.patient.id,
    patientId: params.patient.id,
    legalBasis: 'Revogação pelo Titular (Art. 8º, §5º LGPD) · Guarda legal CFM nº 1.821/2007',
    summary: `Consentimento LGPD de ${params.patient.fullName} revogado. Motivo: ${params.reason}`,
  });
  return target || null;
}

function sanitizeStaff(s: StaticStaffMember) {
  const { passwordHash, ...rest } = s;
  return { ...rest, hasPassword: Boolean(passwordHash) };
}

export async function handleStaticApiRequest(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = new URL(input, window.location.origin);
  const path = url.pathname;
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers || {});
  let body: Record<string, unknown> = {};
  if (typeof init.body === 'string' && init.body.trim()) {
    try {
      body = JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }

  const db = readDb();

  // --- AUTH ---
  if (path === '/api/auth/status' && method === 'GET') {
    return jsonRes({ needsInitialSetup: db.staff.length === 0 });
  }

  if (path === '/api/auth/setup' && method === 'POST') {
    if (db.staff.length > 0) {
      return jsonRes(
        { error: 'O administrador inicial já foi configurado. Faça login normalmente.' },
        403,
      );
    }
    const name = cleanStr(body.name, 100);
    const email = cleanStr(body.email, 160).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (name.length < 3 || email.length < 3 || password.length < 6) {
      return jsonRes(
        { error: 'Informe nome (mín. 3 letras), usuário/e-mail e senha com pelo menos 6 caracteres.' },
        400,
      );
    }
    const normalizedEmail = email.includes('@') ? email : `${email}@clinicapro.local`;
    const member: StaticStaffMember = {
      id: genId('dev'),
      name,
      email: normalizedEmail,
      role: 'developer',
      specialty: 'Administração & Desenvolvimento',
      active: true,
      isPublicDoctor: false,
      registrationStatus: 'validado',
      passwordHash: await hashPass(password),
      createdAt: new Date().toISOString(),
    };
    db.staff.push(member);
    db.auditLogs.unshift({
      id: genId('aud'),
      timestamp: member.createdAt,
      actorId: member.id,
      actorName: member.name,
      actorRole: 'developer',
      action: 'INITIAL_SETUP',
      targetType: 'staff',
      targetId: member.id,
      summary: `Administrador desenvolvedor inicial ${member.name} configurado.`,
    });
    writeDb(db);
    const session = createStaffSession(member);
    return jsonRes(
      {
        token: session.token,
        user: {
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          specialty: member.specialty,
        },
      },
      201,
    );
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const emailInput = cleanStr(body.email, 160).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const member = db.staff.find(
      (s) =>
        s.active &&
        (s.email.toLowerCase() === emailInput ||
          (s.email.endsWith('@clinicapro.local') &&
            s.email.split('@')[0].toLowerCase() === emailInput)),
    );
    if (!member || !(await verifyPass(password, member.passwordHash))) {
      return jsonRes({ error: 'Credenciais inválidas ou usuário desativado.' }, 401);
    }
    const session = createStaffSession(member);
    db.auditLogs.unshift({
      id: genId('aud'),
      timestamp: new Date().toISOString(),
      actorId: member.id,
      actorName: member.name,
      actorRole: member.role,
      action: 'AUTH_LOGIN',
      targetType: 'auth',
      targetId: member.id,
      summary: `Login administrativo realizado por ${member.name}.`,
    });
    writeDb(db);
    return jsonRes({
      token: session.token,
      user: {
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        crm: member.crm,
        specialty: member.specialty,
      },
    });
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const authUser = getStaffSession(headers);
    if (!authUser) {
      return jsonRes({ error: 'Sessão inválida ou expirada.' }, 401);
    }
    return jsonRes({
      user: {
        id: authUser.sub,
        name: authUser.name,
        email: authUser.email,
        role: authUser.role,
        crm: authUser.crm,
        specialty: authUser.specialty,
      },
    });
  }

  // --- PUBLIC ---
  if (path === '/api/public/clinic' && method === 'GET') {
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
    return jsonRes({
      clinicName: db.siteConfig.clinicName,
      address: db.siteConfig.address,
      phone: db.siteConfig.phone,
      hours: db.siteConfig.hours,
      specialties,
      doctors,
      siteConfig: db.siteConfig,
    });
  }

  if (path === '/api/public/lgpd-policy' && method === 'GET') {
    return jsonRes({
      clinicName: db.siteConfig.tradeName || db.siteConfig.clinicName,
      policy: db.lgpdPolicy,
    });
  }

  if (path === '/api/public/slots' && method === 'GET') {
    const doctorId = cleanStr(url.searchParams.get('doctorId'), 64);
    const date = cleanStr(url.searchParams.get('date'), 16);
    if (!doctorId || !isValidDateStr(date)) {
      return jsonRes({ error: 'Parâmetros doctorId e date são obrigatórios.' }, 400);
    }
    const doctor = db.staff.find(
      (s) =>
        s.id === doctorId &&
        (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro') &&
        s.active &&
        s.isPublicDoctor !== false,
    );
    if (!doctor) {
      return jsonRes({ error: 'Profissional não encontrado.' }, 404);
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
    return jsonRes({
      date,
      doctorId,
      checkedAt: new Date().toISOString(),
      slots: CLINIC_SLOTS.map((time) => ({ time, available: !occupied.has(time) })),
    });
  }

  if (path === '/api/public/appointments' && method === 'POST') {
    const fullName = cleanStr(body.fullName, 120);
    const phone = cleanStr(body.phone, 40);
    const email = cleanStr(body.email, 160).toLowerCase();
    const birthDate = cleanStr(body.birthDate, 16);
    const insurance = cleanStr(body.insurance, 80) || 'Particular';
    const doctorId = cleanStr(body.doctorId, 64);
    const date = cleanStr(body.date, 16);
    const time = cleanStr(body.time, 8);
    const type = (cleanStr(body.type, 40) || 'Primeira Consulta') as AppointmentType;
    const notes = cleanStr(body.notes, 500);
    if (body.lgpdConsentAccepted !== true) {
      return jsonRes(
        { error: 'É obrigatório aceitar o Termo de Consentimento LGPD para prosseguir com o agendamento.' },
        400,
      );
    }
    if (fullName.length < 3) {
      return jsonRes({ error: 'Informe seu nome completo.' }, 400);
    }
    if (normDigits(phone).length < 10) {
      return jsonRes({ error: 'Informe um telefone/WhatsApp válido com DDD.' }, 400);
    }
    if (!isValidEmailStr(email)) {
      return jsonRes({ error: 'Informe um e-mail válido.' }, 400);
    }
    if (!isValidDateStr(birthDate)) {
      return jsonRes({ error: 'Informe uma data de nascimento válida.' }, 400);
    }
    if (!doctorId || !isValidDateStr(date) || !CLINIC_SLOTS.includes(time)) {
      return jsonRes({ error: 'Selecione uma data e horário válidos.' }, 400);
    }
    const doctor = db.staff.find(
      (s) =>
        s.id === doctorId &&
        (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro') &&
        s.active &&
        s.isPublicDoctor !== false,
    );
    if (!doctor) return jsonRes({ error: 'Profissional selecionado indisponível.' }, 404);
    const conflict = db.appointments.some(
      (a) =>
        a.doctorId === doctorId &&
        a.date === date &&
        a.time === time &&
        a.status !== 'cancelado' &&
        a.status !== 'falta',
    );
    if (conflict) {
      return jsonRes(
        { error: 'Este horário acabou de ser preenchido. Escolha outro horário disponível.' },
        409,
      );
    }

    const now = new Date().toISOString();
    const phoneDigits = normDigits(phone);
    let patient = db.patients.find(
      (p) =>
        p.email.toLowerCase() === email ||
        (phoneDigits.length >= 10 && normDigits(p.phone) === phoneDigits),
    );
    if (!patient) {
      patient = {
        id: genId('pat'),
        protocolCode: genProtocol('PAC'),
        fullName,
        cpf: '',
        birthDate,
        phone,
        whatsapp: phone,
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
      db.patients.unshift(patient);
    } else if (!patient.protocolCode) {
      patient.protocolCode = genProtocol('PAC');
    }
    recordLgpd(db, {
      patient,
      scopes: normalizeScopes(
        ['coleta_dados_cadastrais', 'dados_sensiveis_saude'],
        Boolean(body.lgpdCommunicationsConsent),
      ),
      channel: 'site_publico',
      collectedBy: patient.fullName,
      actorId: patient.id,
      actorName: patient.fullName,
      actorRole: 'patient',
    });

    const protocolCode = genProtocol('CP');
    const apt: Appointment = {
      id: genId('apt'),
      protocolCode,
      patientId: patient.id,
      patientNameSnapshot: patient.fullName,
      patientPhoneSnapshot: patient.phone,
      doctorId: doctor.id,
      doctorNameSnapshot: doctor.name,
      specialty: doctor.specialty || 'Clínica Médica',
      date,
      time,
      durationMin: doctor.consultationDurationMin || 30,
      type,
      status: 'agendado',
      notes,
      source: 'publico',
      createdAt: now,
      updatedAt: now,
    };
    db.appointments.unshift(apt);
    const [y, m, d] = date.split('-');
    const brDate = `${d}/${m}/${y}`;
    const notification: ConfirmationNotification = {
      id: genId('notif'),
      appointmentId: apt.id,
      protocolCode,
      recipientName: patient.fullName,
      recipientEmail: patient.email,
      recipientPhone: patient.phone,
      channel: 'Comprovante Digital',
      subject: `Comprovante de Consulta ${db.siteConfig.clinicName} · Protocolo ${protocolCode}`,
      message: `Olá, ${patient.fullName.split(' ')[0]}! Sua consulta com ${doctor.name} (${apt.specialty}) está registrada para ${brDate} às ${time}. Protocolo: ${protocolCode} · Protocolo do paciente: ${patient.protocolCode}.`,
      sentAt: now,
    };
    db.notifications.unshift(notification);
    writeDb(db);
    return jsonRes(
      {
        protocolCode,
        patientProtocol: patient.protocolCode,
        doctorName: doctor.name,
        specialty: apt.specialty,
        date,
        time,
        type,
        status: apt.status,
        notification,
      },
      201,
    );
  }

  if (path === '/api/public/care-requests' && method === 'POST') {
    const fullName = cleanStr(body.fullName, 120);
    const phone = cleanStr(body.phone, 40);
    const email = cleanStr(body.email, 160).toLowerCase();
    const birthDate = cleanStr(body.birthDate, 16);
    const insurance = cleanStr(body.insurance, 80) || 'Particular';
    const specialty = cleanStr(body.specialty, 120) || 'Clínica Geral';
    const notes = cleanStr(body.notes, 500);
    if (body.lgpdConsentAccepted !== true) {
      return jsonRes(
        { error: 'É obrigatório aceitar o Termo de Consentimento LGPD para enviar sua solicitação.' },
        400,
      );
    }
    if (fullName.length < 3) {
      return jsonRes({ error: 'Informe seu nome completo.' }, 400);
    }
    if (normDigits(phone).length < 10) {
      return jsonRes({ error: 'Informe um telefone/WhatsApp válido com DDD.' }, 400);
    }
    if (!isValidEmailStr(email)) {
      return jsonRes({ error: 'Informe um e-mail válido.' }, 400);
    }
    if (!isValidDateStr(birthDate)) {
      return jsonRes({ error: 'Informe uma data de nascimento válida.' }, 400);
    }
    if (notes.length < 5) {
      return jsonRes(
        { error: 'Descreva brevemente o motivo ou sintomas da sua solicitação de atendimento.' },
        400,
      );
    }
    const now = new Date().toISOString();
    const phoneDigits = normDigits(phone);
    let patient = db.patients.find(
      (p) =>
        p.email.toLowerCase() === email ||
        (phoneDigits.length >= 10 && normDigits(p.phone) === phoneDigits),
    );
    if (!patient) {
      patient = {
        id: genId('pat'),
        protocolCode: genProtocol('PAC'),
        fullName,
        cpf: '',
        birthDate,
        phone,
        whatsapp: phone,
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
      db.patients.unshift(patient);
    } else if (!patient.protocolCode) {
      patient.protocolCode = genProtocol('PAC');
    }
    recordLgpd(db, {
      patient,
      scopes: normalizeScopes(
        ['coleta_dados_cadastrais', 'dados_sensiveis_saude'],
        Boolean(body.lgpdCommunicationsConsent),
      ),
      channel: 'site_publico',
      collectedBy: patient.fullName,
      actorId: patient.id,
      actorName: patient.fullName,
      actorRole: 'patient',
    });

    const protocolCode = genProtocol('SOL');
    const careReq: CareRequest = {
      id: genId('req'),
      protocolCode,
      patientId: patient.id,
      patientName: patient.fullName,
      patientPhone: patient.phone,
      patientEmail: patient.email,
      specialty,
      preferredDate: cleanStr(body.preferredDate, 16) || undefined,
      preferredPeriod: (cleanStr(body.preferredPeriod, 32) || 'Qualquer horário') as CareRequest['preferredPeriod'],
      urgency: (cleanStr(body.urgency, 24) || 'Rotina') as CareRequest['urgency'],
      notes,
      status: 'pendente',
      createdAt: now,
      updatedAt: now,
    };
    db.careRequests.unshift(careReq);

    const notification: ConfirmationNotification = {
      id: genId('notif'),
      appointmentId: careReq.id,
      protocolCode: careReq.protocolCode,
      recipientName: patient.fullName,
      recipientEmail: patient.email,
      recipientPhone: patient.phone,
      channel: 'Comprovante Digital',
      subject: `Solicitação de Atendimento ${db.siteConfig.clinicName} · Protocolo ${careReq.protocolCode}`,
      message: `Olá, ${patient.fullName.split(' ')[0]}! Sua solicitação de atendimento em ${specialty} (${careReq.urgency} · ${careReq.preferredPeriod}) foi registrada na fila da recepção. Protocolo: ${careReq.protocolCode} · Protocolo do paciente: ${patient.protocolCode}.`,
      sentAt: now,
    };
    db.notifications.unshift(notification);
    writeDb(db);
    return jsonRes(
      {
        protocolCode,
        patientProtocol: patient.protocolCode,
        specialty: careReq.specialty,
        preferredDate: careReq.preferredDate,
        preferredPeriod: careReq.preferredPeriod,
        urgency: careReq.urgency,
        status: careReq.status,
        notification,
      },
      201,
    );
  }

  if (path === '/api/public/appointments/lookup' && method === 'POST') {
    const code = cleanStr(body.protocolCode, 32).toUpperCase();
    const contact = cleanStr(body.contact, 120).toLowerCase();
    const digits = normDigits(contact);
    const apt = db.appointments.find((a) => a.protocolCode.toUpperCase() === code);
    if (apt) {
      const pat = db.patients.find((p) => p.id === apt.patientId);
      const matches =
        (digits && normDigits(apt.patientPhoneSnapshot) === digits) ||
        (pat && pat.email.toLowerCase() === contact);
      if (!matches) return jsonRes({ error: 'Agendamento não encontrado.' }, 404);
      return jsonRes({
        kind: 'appointment',
        protocolCode: apt.protocolCode,
        patientProtocol: pat?.protocolCode,
        patientFirstName: apt.patientNameSnapshot.split(' ')[0],
        doctorName: apt.doctorNameSnapshot,
        specialty: apt.specialty,
        date: apt.date,
        time: apt.time,
        type: apt.type,
        status: apt.status,
      });
    }
    const req = db.careRequests.find((r) => r.protocolCode.toUpperCase() === code);
    if (req) {
      const matches =
        (digits && normDigits(req.patientPhone) === digits) ||
        req.patientEmail.toLowerCase() === contact;
      if (!matches) return jsonRes({ error: 'Solicitação não encontrada.' }, 404);
      return jsonRes({
        kind: 'care_request',
        protocolCode: req.protocolCode,
        patientFirstName: req.patientName.split(' ')[0],
        doctorName: 'Triagem da Recepção',
        specialty: req.specialty,
        date: req.preferredDate || req.createdAt.slice(0, 10),
        time: req.preferredPeriod,
        type: req.urgency,
        status: req.status,
      });
    }
    return jsonRes({ error: 'Protocolo não encontrado.' }, 404);
  }

  if (path === '/api/public/appointments/cancel' && method === 'POST') {
    const code = cleanStr(body.protocolCode, 32).toUpperCase();
    const contact = cleanStr(body.contact, 120).toLowerCase();
    const digits = normDigits(contact);
    const apt = db.appointments.find((a) => a.protocolCode.toUpperCase() === code);
    if (!apt) return jsonRes({ error: 'Agendamento não encontrado.' }, 404);
    const pat = db.patients.find((p) => p.id === apt.patientId);
    const matches =
      (digits && normDigits(apt.patientPhoneSnapshot) === digits) ||
      (pat && pat.email.toLowerCase() === contact);
    if (!matches) return jsonRes({ error: 'Dados de confirmação inválidos.' }, 403);
    apt.status = 'cancelado';
    apt.updatedAt = new Date().toISOString();
    writeDb(db);
    return jsonRes({ ok: true, status: 'cancelado' });
  }

  // --- PATIENT PORTAL ---
  if (path === '/api/patient-portal/login' && method === 'POST') {
    const protocolCode = cleanStr(body.protocolCode, 32).toUpperCase();
    const contact = cleanStr(body.contact, 120).toLowerCase();
    const birthDate = cleanStr(body.birthDate, 16);
    if (!protocolCode || !contact || !isValidDateStr(birthDate)) {
      return jsonRes(
        { error: 'Informe seu protocolo individual (PAC-...), e-mail ou telefone e data de nascimento.' },
        400,
      );
    }
    const digits = normDigits(contact);
    const pat = db.patients.find((p) => {
      const matchesProtocol =
        (p.protocolCode || '').toUpperCase() === protocolCode ||
        db.appointments.some(
          (a) => a.patientId === p.id && a.protocolCode.toUpperCase() === protocolCode,
        );
      const matchesContact =
        (digits.length >= 8 && normDigits(p.phone) === digits) ||
        (contact && p.email.toLowerCase() === contact);
      const matchesBirth = p.birthDate === birthDate;
      return matchesProtocol && matchesContact && matchesBirth;
    });
    if (!pat) {
      return jsonRes(
        { error: 'Dados não conferem com o cadastro individual do paciente.' },
        401,
      );
    }
    const session = createPatientSession(pat);
    return jsonRes({
      token: session.token,
      patient: {
        id: pat.id,
        protocolCode: pat.protocolCode || '',
        fullName: pat.fullName,
        email: pat.email,
        phone: pat.phone,
        whatsapp: pat.whatsapp || pat.phone,
        address: pat.address,
        birthDate: pat.birthDate,
        insurance: pat.insurance,
      },
    });
  }

  if (path.startsWith('/api/patient-portal/')) {
    const pSession = getPatientSession(headers);
    if (!pSession) return jsonRes({ error: 'Autenticação do paciente necessária.' }, 401);
    const pat = db.patients.find((p) => p.id === pSession.patientId);
    if (!pat) return jsonRes({ error: 'Paciente não encontrado.' }, 404);

    if (path === '/api/patient-portal/me' && method === 'GET') {
      return jsonRes({
        clinic: {
          clinicName: db.siteConfig.clinicName,
          tradeName: db.siteConfig.tradeName,
          phone: db.siteConfig.phone,
          address: db.siteConfig.address,
          documentFooterText: db.siteConfig.documentFooterText,
        },
        patient: {
          id: pat.id,
          protocolCode: pat.protocolCode || '',
          fullName: pat.fullName,
          email: pat.email,
          phone: pat.phone,
          whatsapp: pat.whatsapp || pat.phone,
          address: pat.address,
          birthDate: pat.birthDate,
          insurance: pat.insurance,
          consentAcceptedAt: pat.consentAcceptedAt,
          lgpdConsentStatus: pat.lgpdConsentStatus,
          lgpdTermVersion: pat.lgpdTermVersion,
          lgpdSensitiveHealthConsent: pat.lgpdSensitiveHealthConsent,
          lgpdCommunicationsConsent: pat.lgpdCommunicationsConsent,
        },
        lgpdPolicy: db.lgpdPolicy,
        lgpdConsents: db.lgpdConsents.filter((c) => c.patientId === pat.id),
        appointments: db.appointments
          .filter((a) => a.patientId === pat.id)
          .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),
        careRequests: db.careRequests
          .filter((r) => r.patientId === pat.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        documents: db.clinicalDocuments
          .filter((d) => d.patientId === pat.id && d.releasedToPatient)
          .sort((a, b) => b.signedAt.localeCompare(a.signedAt)),
        examAnalyses: db.examAnalyses.filter((e) => e.patientId === pat.id),
        payments: db.financialTransactions
          .filter((f) => f.patientId === pat.id && f.kind === 'receita')
          .sort((a, b) => b.date.localeCompare(a.date)),
      });
    }

    if (path === '/api/patient-portal/me' && method === 'PATCH') {
      pat.phone = cleanStr(body.phone, 40) || pat.phone;
      pat.whatsapp = cleanStr(body.whatsapp, 40) || pat.whatsapp;
      pat.email = cleanStr(body.email, 160) || pat.email;
      pat.address = cleanStr(body.address, 240) || pat.address;
      pat.updatedAt = new Date().toISOString();
      writeDb(db);
      return jsonRes({ ok: true });
    }

    if (path === '/api/patient-portal/reschedule-request' && method === 'POST') {
      const now = new Date().toISOString();
      const careRequest: CareRequest = {
        id: genId('req'),
        protocolCode: genProtocol('SOL'),
        patientId: pat.id,
        patientName: pat.fullName,
        patientPhone: pat.phone,
        patientEmail: pat.email,
        specialty: cleanStr(body.specialty, 120) || 'Reagendamento',
        preferredDate: cleanStr(body.preferredDate, 16) || undefined,
        preferredPeriod: 'Qualquer horário',
        urgency: 'Rotina',
        notes: cleanStr(body.notes, 400),
        status: 'pendente',
        createdAt: now,
        updatedAt: now,
      };
      db.careRequests.unshift(careRequest);
      writeDb(db);
      return jsonRes({ careRequest }, 201);
    }

    if (path === '/api/patient-portal/lgpd-consent' && method === 'POST') {
      const consent = recordLgpd(db, {
        patient: pat,
        scopes: normalizeScopes(body.scopes, Boolean(body.includeCommunications)),
        channel: 'portal_paciente',
        collectedBy: pat.fullName,
        actorId: pat.id,
        actorName: pat.fullName,
        actorRole: 'patient',
      });
      writeDb(db);
      return jsonRes({ consent }, 201);
    }

    if (path === '/api/patient-portal/lgpd-revoke' && method === 'POST') {
      const reason =
        cleanStr(body.reason, 300) ||
        'Revogação solicitada diretamente pelo titular no Portal do Paciente.';
      const consent = revokeLgpd(db, {
        patient: pat,
        reason,
        actorId: pat.id,
        actorName: pat.fullName,
        actorRole: 'patient',
      });
      writeDb(db);
      return jsonRes({ ok: true, consent });
    }

    if (path === '/api/patient-portal/lgpd-export' && method === 'GET') {
      const now = new Date().toISOString();
      db.auditLogs.unshift({
        id: genId('aud'),
        timestamp: now,
        actorId: pat.id,
        actorName: pat.fullName,
        actorRole: 'patient',
        action: 'LGPD_DATA_PORTABILITY_EXPORT',
        targetType: 'lgpd_consent',
        targetId: pat.id,
        patientId: pat.id,
        legalBasis: 'Direito de Acesso e Portabilidade (Art. 18 LGPD)',
        summary: `Titular ${pat.fullName} exportou seus dados pelo Portal do Paciente.`,
      });
      writeDb(db);
      return jsonRes({
        exportedAt: now,
        clinic: { clinicName: db.siteConfig.tradeName || db.siteConfig.clinicName, dpo: db.lgpdPolicy },
        patient: pat,
        consents: db.lgpdConsents.filter((c) => c.patientId === pat.id),
        appointments: db.appointments.filter((a) => a.patientId === pat.id),
        documents: db.clinicalDocuments.filter((d) => d.patientId === pat.id && d.releasedToPatient),
      });
    }
  }

  // --- ADMIN AUTH GUARD ---
  const staffSession = getStaffSession(headers);
  if (!staffSession || !ALL_ROLES.includes(staffSession.role)) {
    return jsonRes({ error: 'Autenticação necessária.' }, 401);
  }
  const actor = staffSession;

  // Dashboard
  if (path === '/api/admin/dashboard' && method === 'GET') {
    const today = new Date().toISOString().slice(0, 10);
    const todayApts = db.appointments.filter((a) => a.date === today);
    const canEhr = ['developer', 'owner', 'doctor', 'dentist', 'health_pro'].includes(actor.role);
    return jsonRes({
      metrics: {
        todayTotal: todayApts.length,
        waitingCount: todayApts.filter((a) => a.status === 'aguardando').length,
        completedToday: todayApts.filter((a) => a.status === 'concluido').length,
        confirmedToday: todayApts.filter((a) => a.status === 'confirmado').length,
        totalPatients: db.patients.length,
        totalRecords: canEhr ? db.medicalRecords.length : null,
        pendingRequests: db.careRequests.filter(
          (r) => r.status === 'pendente' || r.status === 'em_analise',
        ).length,
      },
    });
  }

  if (path === '/api/admin/appointments' && method === 'GET') {
    const date = cleanStr(url.searchParams.get('date'), 16);
    const doctorId = cleanStr(url.searchParams.get('doctorId'), 64);
    const status = cleanStr(url.searchParams.get('status'), 32);
    const unitId = cleanStr(url.searchParams.get('unitId'), 64);
    const q = cleanStr(url.searchParams.get('q'), 80).toLowerCase();
    const isDoctorOnly =
      actor.role === 'doctor' || actor.role === 'dentist' || actor.role === 'health_pro';
    const list = db.appointments
      .filter((a) => {
        if (isDoctorOnly && a.doctorId !== actor.sub) return false;
        if (date && a.date !== date) return false;
        if (doctorId && doctorId !== 'all' && a.doctorId !== doctorId) return false;
        if (status && status !== 'all' && a.status !== status) return false;
        if (unitId && unitId !== 'all' && a.unitId !== unitId) return false;
        if (
          q &&
          !a.patientNameSnapshot.toLowerCase().includes(q) &&
          !a.protocolCode.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    return jsonRes({ appointments: list });
  }

  if (path === '/api/admin/appointments' && method === 'POST') {
    const patient = db.patients.find((p) => p.id === cleanStr(body.patientId, 64));
    const doctor = db.staff.find((s) => s.id === cleanStr(body.doctorId, 64));
    if (!patient || !doctor) return jsonRes({ error: 'Paciente ou profissional inválido.' }, 400);
    const date = cleanStr(body.date, 16);
    const time = cleanStr(body.time, 8);
    const isOverbook = Boolean(body.isOverbook);
    if (!isOverbook) {
      const conflict = db.appointments.some(
        (a) =>
          a.doctorId === doctor.id &&
          a.date === date &&
          a.time === time &&
          a.status !== 'cancelado' &&
          a.status !== 'falta',
      );
      if (conflict) {
        return jsonRes(
          { error: 'Horário já ocupado para este profissional (marque Encaixe para sobrepor).' },
          409,
        );
      }
    }
    const unitId = cleanStr(body.unitId, 64) || undefined;
    const unit = unitId ? db.units.find((u) => u.id === unitId) : undefined;
    const now = new Date().toISOString();
    const apt: Appointment = {
      id: genId('apt'),
      protocolCode: genProtocol('CP'),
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
      durationMin: doctor.consultationDurationMin || 30,
      isOverbook,
      type: (cleanStr(body.type, 40) || 'Primeira Consulta') as AppointmentType,
      status: 'confirmado',
      notes: cleanStr(body.notes, 400),
      source: 'recepcao',
      createdAt: now,
      updatedAt: now,
    };
    db.appointments.unshift(apt);
    writeDb(db);
    return jsonRes({ appointment: apt }, 201);
  }

  if (path.startsWith('/api/admin/appointments/') && path.endsWith('/status') && method === 'PATCH') {
    const id = path.split('/')[4];
    const apt = db.appointments.find((a) => a.id === id);
    if (!apt) return jsonRes({ error: 'Agendamento não encontrado.' }, 404);
    apt.status = cleanStr(body.status, 32) as AppointmentStatus;
    apt.updatedAt = new Date().toISOString();
    writeDb(db);
    return jsonRes({ appointment: apt });
  }

  if (path.startsWith('/api/admin/appointments/') && method === 'PUT') {
    const id = path.split('/')[4];
    const apt = db.appointments.find((a) => a.id === id);
    if (!apt) return jsonRes({ error: 'Agendamento não encontrado.' }, 404);
    const doctorId = cleanStr(body.doctorId, 64) || apt.doctorId;
    const doctor = db.staff.find((s) => s.id === doctorId && s.active);
    if (!doctor) return jsonRes({ error: 'Profissional não encontrado.' }, 404);
    const unitId = cleanStr(body.unitId, 64) || undefined;
    const unit = unitId ? db.units.find((u) => u.id === unitId) : undefined;
    const date = cleanStr(body.date, 16) || apt.date;
    const time = cleanStr(body.time, 8) || apt.time;
    const nextStatus = (cleanStr(body.status, 32) || apt.status) as AppointmentStatus;
    const isOverbook = Boolean(body.isOverbook);
    const isInactive = nextStatus === 'cancelado' || nextStatus === 'falta';
    if (!isInactive && !isOverbook) {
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
        return jsonRes(
          { error: 'Já existe outro agendamento neste horário (marque Encaixe para sobrepor).' },
          409,
        );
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
    apt.durationMin = Number(body.durationMin) || apt.durationMin || 30;
    apt.isOverbook = isOverbook;
    if (body.type) apt.type = cleanStr(body.type, 40) as AppointmentType;
    apt.status = nextStatus;
    apt.notes = cleanStr(body.notes, 500);
    apt.updatedAt = now;
    db.auditLogs.unshift({
      id: genId('aud'),
      timestamp: now,
      actorId: actor.sub,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'APPOINTMENT_UPDATE',
      targetType: 'appointment',
      targetId: apt.id,
      patientId: apt.patientId,
      summary: `Agendamento ${apt.protocolCode} atualizado para ${date} ${time} com ${doctor.name} (${apt.status}).`,
    });
    writeDb(db);
    return jsonRes({ appointment: apt });
  }

  if (path === '/api/admin/care-requests' && method === 'GET') {
    return jsonRes({ careRequests: db.careRequests });
  }

  if (path.startsWith('/api/admin/care-requests/') && path.endsWith('/status') && method === 'PATCH') {
    const id = path.split('/')[4];
    const reqItem = db.careRequests.find((r) => r.id === id);
    if (!reqItem) return jsonRes({ error: 'Solicitação não encontrada.' }, 404);
    reqItem.status = cleanStr(body.status, 32) as CareRequestStatus;
    reqItem.updatedAt = new Date().toISOString();
    writeDb(db);
    return jsonRes({ careRequest: reqItem });
  }

  if (path === '/api/admin/doctors' && method === 'GET') {
    return jsonRes({
      doctors: db.staff
        .filter((s) => (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro') && s.active)
        .map((d) => ({ id: d.id, name: d.name, specialty: d.specialty || '', crm: d.crm || '' })),
    });
  }

  if (path === '/api/admin/notifications' && method === 'GET') {
    return jsonRes({ notifications: db.notifications });
  }

  // Patients
  if (path === '/api/admin/patients' && method === 'GET') {
    const canViewClinical = CLINICAL_ROLES.includes(actor.role);
    const search = cleanStr(url.searchParams.get('q'), 100).toLowerCase();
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
    const patients = list.map((p) => {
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
    return jsonRes({ patients });
  }

  if (path === '/api/admin/patients' && method === 'POST') {
    const now = new Date().toISOString();
    const patient: Patient = {
      id: genId('pat'),
      protocolCode: genProtocol('PAC'),
      fullName: cleanStr(body.fullName, 120),
      cpf: cleanStr(body.cpf, 20),
      birthDate: cleanStr(body.birthDate, 16),
      sex: cleanStr(body.sex, 24) as Patient['sex'],
      phone: cleanStr(body.phone, 40),
      whatsapp: cleanStr(body.whatsapp, 40),
      email: cleanStr(body.email, 160),
      address: cleanStr(body.address, 240),
      insurance: cleanStr(body.insurance, 80) || 'Particular',
      emergencyContact: cleanStr(body.emergencyContact, 120),
      bloodType: cleanStr(body.bloodType, 10),
      allergies: Array.isArray(body.allergies) ? (body.allergies as string[]) : [],
      chronicConditions: Array.isArray(body.chronicConditions) ? (body.chronicConditions as string[]) : [],
      notes: cleanStr(body.notes, 500),
      createdAt: now,
      updatedAt: now,
    };
    db.patients.unshift(patient);
    if (body.lgpdConsentAccepted !== false) {
      recordLgpd(db, {
        patient,
        scopes: normalizeScopes(body.lgpdScopes, Boolean(body.lgpdCommunicationsConsent)),
        channel: 'recepcao',
        collectedBy: actor.name,
        actorId: actor.sub,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }
    writeDb(db);
    return jsonRes({ patient }, 201);
  }

  if (path.startsWith('/api/admin/patients/') && path.endsWith('/attachments') && method === 'POST') {
    const id = path.split('/')[4];
    const patient = db.patients.find((p) => p.id === id);
    if (!patient) return jsonRes({ error: 'Paciente não encontrado.' }, 404);
    const name = cleanStr(body.name, 140);
    const mimeType = cleanStr(body.mimeType, 80);
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!name || !allowed.includes(mimeType)) {
      return jsonRes({ error: 'Formato inválido. Envie PDF, JPG, PNG ou WEBP.' }, 400);
    }
    if (!Array.isArray(patient.attachments)) patient.attachments = [];
    const att: PatientAttachment = {
      id: genId('att'),
      name,
      category: (cleanStr(body.category, 24) || 'Documento') as PatientAttachment['category'],
      mimeType,
      sizeBytes: Math.round((dataUrl.length * 3) / 4),
      dataUrl: dataUrl || undefined,
      uploadedAt: new Date().toISOString(),
      uploadedBy: actor.name,
    };
    patient.attachments.unshift(att);
    writeDb(db);
    return jsonRes({ attachment: att }, 201);
  }

  if (path.startsWith('/api/admin/patients/') && method === 'PUT') {
    const id = path.split('/')[4];
    const patient = db.patients.find((p) => p.id === id);
    if (!patient) return jsonRes({ error: 'Paciente não encontrado.' }, 404);
    const fullName = cleanStr(body.fullName, 120);
    const birthDate = cleanStr(body.birthDate, 16);
    const phone = cleanStr(body.phone, 32);
    if (fullName.length < 3 || !isValidDateStr(birthDate) || normDigits(phone).length < 10) {
      return jsonRes({ error: 'Nome, data de nascimento e telefone são obrigatórios.' }, 400);
    }
    const rawSex = cleanStr(body.sex, 24);
    patient.fullName = fullName;
    patient.cpf = cleanStr(body.cpf, 20);
    patient.rg = cleanStr(body.rg, 24) || undefined;
    patient.birthDate = birthDate;
    patient.sex =
      rawSex === 'Feminino' || rawSex === 'Masculino' || rawSex === 'Outro'
        ? rawSex
        : 'Não informado';
    patient.phone = phone;
    patient.whatsapp = cleanStr(body.whatsapp, 32) || phone;
    patient.email = cleanStr(body.email, 160).toLowerCase();
    patient.address = cleanStr(body.address, 240);
    patient.legalGuardian = cleanStr(body.legalGuardian, 120) || undefined;
    patient.insurance = cleanStr(body.insurance, 80) || 'Particular';
    patient.cardNumber = cleanStr(body.cardNumber, 60) || undefined;
    patient.emergencyContact = cleanStr(body.emergencyContact, 120);
    patient.notes = cleanStr(body.notes, 1000) || undefined;
    if (CLINICAL_ROLES.includes(actor.role)) {
      if (typeof body.bloodType === 'string') {
        patient.bloodType = cleanStr(body.bloodType, 16) || patient.bloodType;
      }
      if (Array.isArray(body.allergies)) {
        patient.allergies = body.allergies.slice(0, 20).map((s) => cleanStr(s, 80)).filter(Boolean);
      }
      if (Array.isArray(body.medicationsInUse)) {
        patient.medicationsInUse = body.medicationsInUse
          .slice(0, 25)
          .map((s) => cleanStr(s, 100))
          .filter(Boolean);
      }
      if (Array.isArray(body.chronicConditions)) {
        patient.chronicConditions = body.chronicConditions
          .slice(0, 20)
          .map((s) => cleanStr(s, 100))
          .filter(Boolean);
      }
      if (typeof body.medicalHistory === 'string') {
        patient.medicalHistory = cleanStr(body.medicalHistory, 2000);
      }
      if (typeof body.dentalHistory === 'string') {
        patient.dentalHistory = cleanStr(body.dentalHistory, 2000);
      }
    }
    patient.updatedAt = new Date().toISOString();
    writeDb(db);
    return jsonRes({ patient });
  }

  if (path.startsWith('/api/admin/patients/') && method === 'DELETE') {
    const id = path.split('/')[4];
    const idx = db.patients.findIndex((p) => p.id === id);
    if (idx === -1) return jsonRes({ error: 'Paciente não encontrado.' }, 404);
    db.patients.splice(idx, 1);
    db.appointments = db.appointments.filter((a) => a.patientId !== id);
    db.careRequests = db.careRequests.filter((c) => c.patientId !== id);
    db.medicalRecords = db.medicalRecords.filter((r) => r.patientId !== id);
    writeDb(db);
    return jsonRes({ deletedId: id });
  }

  if (path.startsWith('/api/admin/patients/') && path.endsWith('/records') && method === 'GET') {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const id = path.split('/')[4];
    const patient = db.patients.find((p) => p.id === id);
    if (!patient) return jsonRes({ error: 'Paciente não encontrado.' }, 404);
    const records = db.medicalRecords
      .filter((r) => r.patientId === id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.signedAt.localeCompare(a.signedAt));
    const appointments = db.appointments
      .filter((a) => a.patientId === id)
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    return jsonRes({ patient, records, appointments });
  }

  if (path.startsWith('/api/admin/patients/') && path.endsWith('/odontogram')) {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const id = path.split('/')[4];
    if (method === 'GET') {
      const existing = db.odontograms.find((o) => o.patientId === id);
      return jsonRes({
        odontogram: existing || {
          patientId: id,
          teeth: {},
          treatments: [],
          updatedAt: new Date().toISOString(),
          updatedBy: actor.name,
        },
      });
    }
    if (method === 'PUT') {
      const now = new Date().toISOString();
      const idx = db.odontograms.findIndex((o) => o.patientId === id);
      const next: DentalOdontogram = {
        patientId: id,
        teeth: (body.teeth as DentalOdontogram['teeth']) || {},
        treatments: (body.treatments as DentalOdontogram['treatments']) || [],
        updatedAt: now,
        updatedBy: actor.name,
      };
      if (idx >= 0) db.odontograms[idx] = next;
      else db.odontograms.push(next);
      writeDb(db);
      return jsonRes({ odontogram: next });
    }
  }

  if (path.startsWith('/api/admin/patients/') && path.endsWith('/documents') && method === 'GET') {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const id = path.split('/')[4];
    return jsonRes({ documents: db.clinicalDocuments.filter((d) => d.patientId === id) });
  }

  if (path.startsWith('/api/admin/patients/') && path.endsWith('/exam-analyses') && method === 'GET') {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const id = path.split('/')[4];
    return jsonRes({ analyses: db.examAnalyses.filter((e) => e.patientId === id) });
  }

  if (path === '/api/admin/records' && method === 'POST') {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const now = new Date().toISOString();
    const rec: MedicalRecord = {
      id: genId('rec'),
      patientId: cleanStr(body.patientId, 64),
      appointmentId: cleanStr(body.appointmentId, 64) || undefined,
      doctorId: actor.sub,
      doctorNameSnapshot: actor.name,
      doctorCrmSnapshot: actor.crm || '',
      date: cleanStr(body.date, 16) || now.slice(0, 10),
      status: (cleanStr(body.status, 24) || 'finalizado') as MedicalRecord['status'],
      chiefComplaint: cleanStr(body.chiefComplaint, 500),
      hpi: cleanStr(body.hpi, 2000),
      physicalExam: cleanStr(body.physicalExam, 2000),
      vitals: (body.vitals as MedicalRecord['vitals']) || {},
      diagnosis: cleanStr(body.diagnosis, 500),
      icd10Code: cleanStr(body.icd10Code, 20),
      carePlan: cleanStr(body.carePlan, 2000),
      prescription: cleanStr(body.prescription, 2000),
      examRequests: cleanStr(body.examRequests, 2000),
      clinicalNotes: cleanStr(body.clinicalNotes, 2000),
      soap: body.soap as MedicalRecord['soap'],
      signedAt: now,
      updatedAt: now,
    };
    db.medicalRecords.unshift(rec);
    if (rec.appointmentId && rec.status === 'finalizado') {
      const linked = db.appointments.find(
        (a) => a.id === rec.appointmentId && a.patientId === rec.patientId,
      );
      if (linked) {
        linked.status = 'concluido';
        linked.updatedAt = now;
      }
    }
    writeDb(db);
    return jsonRes({ record: rec }, 201);
  }

  if (path.startsWith('/api/admin/records/') && method === 'PUT') {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const id = path.split('/')[4];
    const rec = db.medicalRecords.find((r) => r.id === id);
    if (!rec) return jsonRes({ error: 'Registro não encontrado.' }, 404);
    const now = new Date().toISOString();
    const isFinalized = (rec.status || 'finalizado') === 'finalizado';
    if (isFinalized) {
      const addendumText = cleanStr(
        body.addendumContent || body.clinicalNotes || body.diagnosis,
        3000,
      );
      if (addendumText.length < 3) {
        return jsonRes(
          { error: 'Registros assinados são imutáveis. Informe o texto do aditamento clínico.' },
          400,
        );
      }
      rec.addendums = rec.addendums || [];
      rec.addendums.push({
        id: genId('add'),
        authorId: actor.sub,
        authorName: actor.name,
        authorCrm: actor.crm || 'Diretoria Clínica',
        content: addendumText,
        createdAt: now,
      });
      rec.updatedAt = now;
    } else {
      rec.status = body.status === 'rascunho' ? 'rascunho' : 'finalizado';
      rec.chiefComplaint = cleanStr(body.chiefComplaint, 500) || rec.chiefComplaint;
      rec.hpi = cleanStr(body.hpi, 3000);
      rec.physicalExam = cleanStr(body.physicalExam, 2000);
      rec.diagnosis = cleanStr(body.diagnosis, 500) || rec.diagnosis;
      rec.icd10Code = cleanStr(body.icd10Code, 20).toUpperCase();
      rec.carePlan = cleanStr(body.carePlan, 2500) || undefined;
      rec.prescription = cleanStr(body.prescription, 3000);
      rec.examRequests = cleanStr(body.examRequests, 2000);
      rec.clinicalNotes = cleanStr(body.clinicalNotes, 3000);
      if (body.vitals && typeof body.vitals === 'object') {
        rec.vitals = body.vitals as MedicalRecord['vitals'];
      }
      if (body.soap && typeof body.soap === 'object') {
        rec.soap = body.soap as MedicalRecord['soap'];
      }
      rec.updatedAt = now;
    }
    writeDb(db);
    return jsonRes({ record: rec });
  }

  if (path.startsWith('/api/admin/records/') && method === 'PATCH') {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const id = path.split('/')[4];
    const rec = db.medicalRecords.find((r) => r.id === id);
    if (!rec) return jsonRes({ error: 'Registro não encontrado.' }, 404);
    if (body.addendumContent) {
      rec.addendums = rec.addendums || [];
      rec.addendums.push({
        id: genId('add'),
        authorId: actor.sub,
        authorName: actor.name,
        authorCrm: actor.crm || '',
        content: cleanStr(body.addendumContent, 2000),
        createdAt: new Date().toISOString(),
      });
    }
    rec.updatedAt = new Date().toISOString();
    writeDb(db);
    return jsonRes({ record: rec });
  }

  if (path === '/api/admin/documents' && method === 'POST') {
    if (!CLINICAL_ROLES.includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito ao corpo clínico.' }, 403);
    }
    const pat = db.patients.find((p) => p.id === cleanStr(body.patientId, 64));
    const doc: ClinicalDocument = {
      id: genId('doc'),
      patientId: cleanStr(body.patientId, 64),
      patientName: pat?.fullName || '',
      doctorId: actor.sub,
      doctorName: actor.name,
      doctorRegister: actor.crm || '',
      doctorSpecialty: actor.specialty || '',
      type: cleanStr(body.type, 80) as ClinicalDocumentType,
      title: cleanStr(body.title, 160),
      content: cleanStr(body.content, 4000),
      releasedToPatient: Boolean(body.releasedToPatient),
      signedAt: new Date().toISOString(),
      verificationCode: genProtocol('CP'),
    };
    db.clinicalDocuments.unshift(doc);
    writeDb(db);
    return jsonRes({ document: doc }, 201);
  }

  // Staff & Public Doctors & Site Config
  if (path === '/api/admin/staff' && method === 'GET') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    return jsonRes({ staff: db.staff.map(sanitizeStaff) });
  }

  if (path === '/api/admin/staff' && method === 'POST') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    const now = new Date().toISOString();
    const password = typeof body.password === 'string' ? body.password : '';
    const member: StaticStaffMember = {
      id: genId('stf'),
      name: cleanStr(body.name, 120),
      email: cleanStr(body.email, 160).toLowerCase(),
      role: (cleanStr(body.role, 32) || 'doctor') as StaffRole,
      specialty: cleanStr(body.specialty, 120),
      crm: cleanStr(body.crm, 40),
      councilType: cleanStr(body.councilType, 16) as StaffMember['councilType'],
      councilUf: cleanStr(body.councilUf, 8),
      rqe: cleanStr(body.rqe, 32),
      cpf: cleanStr(body.cpf, 20),
      phone: cleanStr(body.phone, 40),
      scheduleHours: cleanStr(body.scheduleHours, 80),
      registrationStatus: (cleanStr(body.registrationStatus, 24) || 'validado') as StaffMember['registrationStatus'],
      unitId: cleanStr(body.unitId, 64) || undefined,
      active: true,
      isPublicDoctor:
        body.role === 'doctor' || body.role === 'dentist' || body.role === 'health_pro',
      passwordHash: password ? await hashPass(password) : '',
      createdAt: now,
    };
    db.staff.push(member);
    writeDb(db);
    return jsonRes({ staff: sanitizeStaff(member) }, 201);
  }

  if (path.startsWith('/api/admin/staff/') && method === 'PATCH') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    const id = path.split('/')[4];
    const member = db.staff.find((s) => s.id === id);
    if (!member) return jsonRes({ error: 'Membro não encontrado.' }, 404);
    if (typeof body.name === 'string' && cleanStr(body.name, 100).length >= 3) {
      member.name = cleanStr(body.name, 100);
    }
    if (typeof body.email === 'string' && cleanStr(body.email, 160).length >= 3) {
      member.email = cleanStr(body.email, 160).toLowerCase();
    }
    if (typeof body.role === 'string' && ALL_ROLES.includes(body.role as StaffRole)) {
      if (member.id !== actor.sub) {
        member.role = body.role as StaffRole;
      }
    }
    if (typeof body.specialty === 'string') member.specialty = cleanStr(body.specialty, 120);
    if (typeof body.crm === 'string') member.crm = cleanStr(body.crm, 40);
    if (typeof body.councilType === 'string') {
      member.councilType = cleanStr(body.councilType, 16) as StaffMember['councilType'];
    }
    if (typeof body.councilUf === 'string') member.councilUf = cleanStr(body.councilUf, 8);
    if (typeof body.rqe === 'string') member.rqe = cleanStr(body.rqe, 32);
    if (typeof body.cpf === 'string') member.cpf = cleanStr(body.cpf, 20);
    if (typeof body.phone === 'string') member.phone = cleanStr(body.phone, 40);
    if (typeof body.scheduleHours === 'string') {
      member.scheduleHours = cleanStr(body.scheduleHours, 80);
    }
    if (typeof body.registrationStatus === 'string') {
      member.registrationStatus = cleanStr(
        body.registrationStatus,
        24,
      ) as StaffMember['registrationStatus'];
    }
    if (typeof body.unitId === 'string') member.unitId = cleanStr(body.unitId, 64) || undefined;
    if (typeof body.active === 'boolean' && member.id !== actor.sub) {
      member.active = body.active;
    }
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length >= 6) {
      member.passwordHash = await hashPass(password);
    }
    writeDb(db);
    return jsonRes({ staff: sanitizeStaff(member) });
  }

  if (path.startsWith('/api/admin/staff/') && method === 'DELETE') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    const id = path.split('/')[4];
    if (id === actor.sub) {
      return jsonRes({ error: 'Você não pode excluir sua própria conta ativa.' }, 400);
    }
    const idx = db.staff.findIndex((s) => s.id === id);
    if (idx === -1) return jsonRes({ error: 'Membro não encontrado.' }, 404);
    db.staff.splice(idx, 1);
    writeDb(db);
    return jsonRes({ ok: true });
  }

  if (path === '/api/admin/site-config' && method === 'GET') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    return jsonRes({
      siteConfig: db.siteConfig,
      doctors: db.staff
        .filter((s) => s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro')
        .map(sanitizeStaff),
    });
  }

  if (path === '/api/admin/site-config' && method === 'PUT') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    db.siteConfig = { ...db.siteConfig, ...(body as unknown as Partial<PublicSiteConfig>) };
    writeDb(db);
    return jsonRes({ siteConfig: db.siteConfig });
  }

  if (path === '/api/admin/public-doctors' && method === 'POST') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    const now = new Date().toISOString();
    const rawRole = cleanStr(body.role, 32);
    const role: StaffRole =
      rawRole === 'dentist' || rawRole === 'health_pro' ? rawRole : 'doctor';
    const member: StaticStaffMember = {
      id: genId('doc'),
      name: cleanStr(body.name, 120),
      email: `${genId('doc')}@clinicapro.local`,
      role,
      specialty: cleanStr(body.specialty, 120),
      crm: cleanStr(body.crm, 40),
      bio: cleanStr(body.bio, 400),
      consultationDurationMin: Number(body.consultationDurationMin) || 30,
      isPublicDoctor: body.isPublicDoctor !== false,
      active: true,
      passwordHash: '',
      createdAt: now,
    };
    db.staff.push(member);
    writeDb(db);
    return jsonRes({ staff: sanitizeStaff(member) }, 201);
  }

  if (path.startsWith('/api/admin/public-doctors/') && method === 'PUT') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    const id = path.split('/')[4];
    const member = db.staff.find(
      (s) => s.id === id && (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro'),
    );
    if (!member) return jsonRes({ error: 'Profissional não encontrado.' }, 404);
    const name = cleanStr(body.name, 100);
    if (name.length >= 3) member.name = name;
    const rawRole = cleanStr(body.role, 20);
    if (rawRole === 'doctor' || rawRole === 'dentist' || rawRole === 'health_pro') {
      member.role = rawRole;
      member.councilType = rawRole === 'dentist' ? 'CRO' : rawRole === 'health_pro' ? 'Outro' : 'CRM';
    }
    if (typeof body.specialty === 'string') member.specialty = cleanStr(body.specialty, 80);
    if (typeof body.crm === 'string') member.crm = cleanStr(body.crm, 40);
    if (typeof body.bio === 'string') member.bio = cleanStr(body.bio, 500);
    if (typeof body.isPublicDoctor === 'boolean') member.isPublicDoctor = body.isPublicDoctor;
    const duration = Number(body.consultationDurationMin);
    if (Number.isFinite(duration) && duration >= 10 && duration <= 120) {
      member.consultationDurationMin = Math.round(duration);
    }
    writeDb(db);
    return jsonRes({ staff: sanitizeStaff(member) });
  }

  if (path.startsWith('/api/admin/public-doctors/') && method === 'DELETE') {
    if (actor.role !== 'developer') return jsonRes({ error: 'Acesso restrito.' }, 403);
    const id = path.split('/')[4];
    const idx = db.staff.findIndex(
      (s) => s.id === id && (s.role === 'doctor' || s.role === 'dentist' || s.role === 'health_pro'),
    );
    if (idx === -1) return jsonRes({ error: 'Profissional não encontrado.' }, 404);
    db.staff.splice(idx, 1);
    writeDb(db);
    return jsonRes({ deletedId: id, ok: true });
  }

  // Units / Blocked / Waiting List / Financial / WhatsApp / Chat / Automations / Audit / LGPD
  if (path === '/api/admin/units' && method === 'GET') return jsonRes({ units: db.units });
  if (path === '/api/admin/units' && method === 'POST') {
    const unit: ClinicUnit = {
      id: genId('uni'),
      name: cleanStr(body.name, 100),
      address: cleanStr(body.address, 220),
      phone: cleanStr(body.phone, 40),
      hours: cleanStr(body.hours, 120) || '08:00 às 18:00',
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.units.push(unit);
    writeDb(db);
    return jsonRes({ unit }, 201);
  }
  if (path.startsWith('/api/admin/units/') && method === 'DELETE') {
    const id = path.split('/')[4];
    db.units = db.units.filter((u) => u.id !== id);
    writeDb(db);
    return jsonRes({ deletedId: id });
  }

  if (path === '/api/admin/waiting-list' && method === 'GET') {
    return jsonRes({ waitingList: db.waitingList });
  }
  if (path === '/api/admin/waiting-list' && method === 'POST') {
    const pat = db.patients.find((p) => p.id === cleanStr(body.patientId, 64));
    const item: WaitingListItem = {
      id: genId('wl'),
      patientId: cleanStr(body.patientId, 64),
      patientName: pat?.fullName || '',
      patientPhone: pat?.phone || '',
      specialty: cleanStr(body.specialty, 100),
      preferredPeriod: 'Qualquer horário',
      priority: (cleanStr(body.priority, 24) || 'Normal') as WaitingListItem['priority'],
      notes: '',
      status: 'aguardando',
      createdAt: new Date().toISOString(),
    };
    db.waitingList.unshift(item);
    writeDb(db);
    return jsonRes({ item, waitingListItem: item }, 201);
  }
  if (path.startsWith('/api/admin/waiting-list/') && path.endsWith('/status') && method === 'PATCH') {
    const id = path.split('/')[4];
    const item = db.waitingList.find((w) => w.id === id);
    if (item) {
      item.status = cleanStr(body.status, 24) as WaitingListItem['status'];
      writeDb(db);
    }
    return jsonRes({ ok: true, item, waitingListItem: item });
  }

  if (path === '/api/admin/financial' && method === 'GET') {
    if (!['developer', 'owner', 'manager', 'reception'].includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito.' }, 403);
    }
    const revenuePaidCents = db.financialTransactions
      .filter((t) => t.kind === 'receita' && t.status === 'pago')
      .reduce((sum, t) => sum + t.amountCents, 0);
    const revenuePendingCents = db.financialTransactions
      .filter((t) => t.kind === 'receita' && t.status === 'pendente')
      .reduce((sum, t) => sum + t.amountCents, 0);
    const expensesPaidCents = db.financialTransactions
      .filter((t) => t.kind === 'despesa' && t.status === 'pago')
      .reduce((sum, t) => sum + t.amountCents, 0);
    return jsonRes({
      transactions: db.financialTransactions,
      summary: {
        revenuePaidCents,
        revenuePendingCents,
        expensesPaidCents,
        netBalanceCents: revenuePaidCents - expensesPaidCents,
      },
    });
  }
  if (path === '/api/admin/financial' && method === 'POST') {
    if (!['developer', 'owner', 'manager', 'reception'].includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito.' }, 403);
    }
    const now = new Date().toISOString();
    const pat = cleanStr(body.patientId, 64)
      ? db.patients.find((p) => p.id === cleanStr(body.patientId, 64))
      : undefined;
    const unit = cleanStr(body.unitId, 64)
      ? db.units.find((u) => u.id === cleanStr(body.unitId, 64))
      : undefined;
    const tx: FinancialTransaction = {
      id: genId('fin'),
      kind: (cleanStr(body.kind, 16) || 'receita') as FinancialTransaction['kind'],
      description: cleanStr(body.description, 200),
      category: cleanStr(body.category, 80) || 'Consultas',
      amountCents: Number(body.amountCents) || 0,
      method: (cleanStr(body.method, 32) || 'PIX') as PaymentMethod,
      status: (cleanStr(body.status, 24) || 'pendente') as FinancialStatus,
      patientId: pat?.id || cleanStr(body.patientId, 64) || undefined,
      patientName: pat?.fullName || cleanStr(body.patientName, 120) || undefined,
      unitId: unit?.id,
      unitName: unit?.name,
      date: cleanStr(body.date, 16) || now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    db.financialTransactions.unshift(tx);
    writeDb(db);
    return jsonRes({ transaction: tx }, 201);
  }
  if (path.startsWith('/api/admin/financial/') && path.endsWith('/status') && method === 'PATCH') {
    if (!['developer', 'owner', 'manager', 'reception'].includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito.' }, 403);
    }
    const id = path.split('/')[4];
    const tx = db.financialTransactions.find((f) => f.id === id);
    if (tx) {
      tx.status = cleanStr(body.status, 24) as FinancialStatus;
      tx.updatedAt = new Date().toISOString();
      writeDb(db);
    }
    return jsonRes({ transaction: tx });
  }

  if (path === '/api/admin/whatsapp' && method === 'GET') {
    return jsonRes({ templates: db.whatsappTemplates, logs: db.whatsappLogs });
  }
  if (path === '/api/admin/whatsapp/templates' && method === 'PUT') {
    if (!['developer', 'owner', 'manager'].includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito.' }, 403);
    }
    const rawTemplates = Array.isArray(body.templates) ? body.templates : [];
    const sanitized = rawTemplates
      .slice(0, 20)
      .map((t: unknown) => {
        const item = (t || {}) as Record<string, unknown>;
        const cat = cleanStr(item.category, 32);
        return {
          id: cleanStr(item.id, 64) || genId('tpl'),
          name: cleanStr(item.name, 80) || 'Modelo',
          category: (
            cat === 'Confirmação' ||
            cat === 'Lembrete' ||
            cat === 'Pagamento' ||
            cat === 'Pós-consulta'
              ? cat
              : 'Atendimento'
          ) as WhatsAppTemplate['category'],
          body: cleanStr(item.body, 800),
        };
      })
      .filter((t) => t.body.length > 0);
    db.whatsappTemplates = sanitized;
    writeDb(db);
    return jsonRes({ templates: db.whatsappTemplates });
  }
  if (path === '/api/admin/whatsapp/send' && method === 'POST') {
    const recipientPhone = cleanStr(body.recipientPhone, 40);
    const message = cleanStr(body.message, 1000);
    const digits = normDigits(recipientPhone);
    if (digits.length < 10 || !message) {
      return jsonRes({ error: 'Telefone com DDD e mensagem são obrigatórios.' }, 400);
    }
    const e164 = digits.length <= 11 ? `55${digits}` : digits;
    const waMeUrl = `https://wa.me/${e164}?text=${encodeURIComponent(message)}`;
    const log: WhatsAppMessageLog = {
      id: genId('wpp'),
      patientId: cleanStr(body.patientId, 64) || undefined,
      recipientName: cleanStr(body.recipientName, 120) || recipientPhone,
      recipientPhone,
      templateName: cleanStr(body.templateName, 80) || 'Mensagem Direta',
      message,
      status: 'link_manual',
      detail: 'Link de atendimento direto via WhatsApp gerado e registrado.',
      sentBy: actor.name,
      sentAt: new Date().toISOString(),
    };
    db.whatsappLogs.unshift(log);
    writeDb(db);
    return jsonRes({ log, waMeUrl }, 201);
  }

  if (path === '/api/admin/chat' && method === 'GET') {
    const ch = cleanStr(url.searchParams.get('channel'), 40);
    return jsonRes({
      messages: db.chatMessages.filter((m) => !ch || m.channel === ch),
    });
  }
  if (path === '/api/admin/chat' && method === 'POST') {
    const msg: InternalChatMessage = {
      id: genId('msg'),
      channel: (cleanStr(body.channel, 40) || 'Geral') as InternalChatMessage['channel'],
      senderId: actor.sub,
      senderName: actor.name,
      senderRole: actor.role,
      content: cleanStr(body.content, 1000),
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(msg);
    writeDb(db);
    return jsonRes({ message: msg }, 201);
  }

  if (path === '/api/admin/automations' && method === 'GET') {
    if (!['developer', 'owner', 'manager'].includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito.' }, 403);
    }
    return jsonRes({ automations: db.automations });
  }
  if (path === '/api/admin/automations' && method === 'PUT') {
    if (!['developer', 'owner', 'manager'].includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito.' }, 403);
    }
    db.automations = { ...db.automations, ...(body as unknown as Partial<AutomationSettings>) };
    writeDb(db);
    return jsonRes({ automations: db.automations });
  }

  if (path === '/api/admin/audit-logs' && method === 'GET') {
    if (!['developer', 'owner', 'manager'].includes(actor.role)) {
      return jsonRes({ error: 'Acesso restrito.' }, 403);
    }
    return jsonRes({ logs: db.auditLogs.slice(0, 150) });
  }

  // Admin LGPD
  if (path === '/api/admin/lgpd/overview' && method === 'GET') {
    const consentedPatients = db.patients.filter((p) => p.lgpdConsentStatus === 'ativo').length;
    const revokedPatients = db.patients.filter((p) => p.lgpdConsentStatus === 'revogado').length;
    const pendingPatientsList = db.patients
      .filter((p) => p.lgpdConsentStatus !== 'ativo')
      .map((p) => ({
        id: p.id,
        fullName: p.fullName,
        protocolCode: p.protocolCode,
        phone: p.phone,
        lgpdConsentStatus: (p.lgpdConsentStatus || 'pendente') as 'pendente' | 'ativo' | 'revogado',
      }));
    return jsonRes({
      policy: db.lgpdPolicy,
      summary: {
        totalPatients: db.patients.length,
        consentedPatients,
        pendingPatients: Math.max(0, db.patients.length - consentedPatients - revokedPatients),
        revokedPatients,
        totalConsents: db.lgpdConsents.length,
        activeConsents: db.lgpdConsents.filter((c) => c.status === 'ativo').length,
        revokedConsents: db.lgpdConsents.filter((c) => c.status === 'revogado').length,
        auditLogsCount: db.auditLogs.length,
      },
      consents: db.lgpdConsents.slice(0, 200),
      pendingPatientsList,
      auditLogs: db.auditLogs.slice(0, 250),
    });
  }

  if (path === '/api/admin/lgpd/consents' && method === 'POST') {
    const pat = db.patients.find((p) => p.id === cleanStr(body.patientId, 64));
    if (!pat) return jsonRes({ error: 'Paciente não encontrado.' }, 404);
    const consent = recordLgpd(db, {
      patient: pat,
      scopes: normalizeScopes(body.scopes, Boolean(body.includeCommunications)),
      channel: 'recepcao',
      collectedBy: actor.name,
      actorId: actor.sub,
      actorName: actor.name,
      actorRole: actor.role,
    });
    writeDb(db);
    return jsonRes({ consent }, 201);
  }

  if (path.startsWith('/api/admin/lgpd/consents/') && path.endsWith('/revoke') && method === 'PATCH') {
    const id = path.split('/')[5];
    const consent = db.lgpdConsents.find((c) => c.id === id);
    if (!consent) return jsonRes({ error: 'Consentimento não encontrado.' }, 404);
    const pat = db.patients.find((p) => p.id === consent.patientId);
    if (pat) {
      revokeLgpd(db, {
        consent,
        patient: pat,
        reason: cleanStr(body.reason, 300) || 'Revogação administrativa.',
        actorId: actor.sub,
        actorName: actor.name,
        actorRole: actor.role,
      });
    } else {
      consent.status = 'revogado';
    }
    writeDb(db);
    return jsonRes({ consent });
  }

  if (path === '/api/admin/lgpd/policy' && method === 'PATCH') {
    db.lgpdPolicy = {
      dpoName: cleanStr(body.dpoName, 120) || db.lgpdPolicy.dpoName,
      dpoEmail: cleanStr(body.dpoEmail, 160) || db.lgpdPolicy.dpoEmail,
      termVersion: cleanStr(body.termVersion, 32) || db.lgpdPolicy.termVersion,
      retentionYears: Number(body.retentionYears) || db.lgpdPolicy.retentionYears,
      policySummary: cleanStr(body.policySummary, 1000) || db.lgpdPolicy.policySummary,
      updatedAt: new Date().toISOString(),
    };
    writeDb(db);
    return jsonRes({ policy: db.lgpdPolicy });
  }

  if (path === '/api/admin/lgpd/audit-export' && method === 'GET') {
    return jsonRes({
      exportedAt: new Date().toISOString(),
      exportedBy: actor.name,
      clinic: { clinicName: db.siteConfig.tradeName || db.siteConfig.clinicName },
      policy: db.lgpdPolicy,
      consents: db.lgpdConsents,
      auditLogs: db.auditLogs,
    });
  }

  if (path.startsWith('/api/ai/')) {
    return jsonRes(
      {
        error:
          'Recursos de inteligência artificial clínica indisponíveis neste ambiente. O preenchimento manual do prontuário permanece ativo.',
      },
      503,
    );
  }

  return jsonRes({ error: 'Rota não encontrada.' }, 404);
}
