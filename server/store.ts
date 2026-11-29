import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Appointment,
  AuditLogEntry,
  AutomationSettings,
  CareRequest,
  ClinicUnit,
  ClinicalDocument,
  ConfirmationNotification,
  DentalOdontogram,
  ExamAnalysisRecord,
  FinancialTransaction,
  InternalChatMessage,
  LgpdConsentRecord,
  LgpdPolicyConfig,
  MedicalRecord,
  Patient,
  PublicSiteConfig,
  StaffMember,
  WaitingListItem,
  WhatsAppMessageLog,
  WhatsAppTemplate,
} from '../src/types.ts';

export interface StoredStaffMember extends StaffMember {
  passwordHash: string;
}

export interface ClinicDatabase {
  staff: StoredStaffMember[];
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

export function createDefaultFloatingButtons() {
  return {
    position: 'right' as const,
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
  };
}

export function createDefaultAutomations(): AutomationSettings {
  return {
    appointmentConfirmation: true,
    reminders24h: true,
    waitlistAutoNotify: true,
    returnNotices: true,
    postConsultFollowUp: true,
    pendingPaymentAlerts: true,
    birthdayGreetingsWithConsent: false,
    internalAdminAlerts: true,
  };
}

export function createDefaultLgpdPolicy(dpoEmail = 'privacidade@clinicapro.com.br'): LgpdPolicyConfig {
  return {
    dpoName: 'Encarregado de Dados (DPO)',
    dpoEmail,
    termVersion: 'v2026.1',
    retentionYears: 20,
    policySummary:
      'Os dados pessoais e sensíveis de saúde são tratados exclusivamente para prestação de assistência médica e odontológica, gestão de agenda, faturamento e cumprimento de obrigação legal (Lei nº 13.709/2018 e Resolução CFM nº 1.821/2007).',
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultWhatsAppTemplates(): WhatsAppTemplate[] {
  return [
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
  ];
}

export function createDefaultSiteConfig(): PublicSiteConfig {
  return {
    clinicName: 'ClínicaPro',
    tradeName: 'ClínicaPro',
    legalName: 'ClínicaPro Serviços Médicos e Odontológicos Ltda.',
    cnpj: '',
    logoUrl: '',
    primaryColor: '#0EA5E9',
    secondaryColor: '#0284C7',
    email: 'atendimento@clinicapro.com.br',
    website: '',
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
    floatingButtons: createDefaultFloatingButtons(),
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'medicina-pro.json');

if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Database path escapes data directory');
}

function createInitialDatabase(): ClinicDatabase {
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
    whatsappTemplates: createDefaultWhatsAppTemplates(),
    whatsappLogs: [],
    automations: createDefaultAutomations(),
    auditLogs: [],
    lgpdConsents: [],
    lgpdPolicy: createDefaultLgpdPolicy(),
    notifications: [],
    siteConfig: createDefaultSiteConfig(),
  };
}

let writeQueue: Promise<void> = Promise.resolve();

export function ensureDatabase(): ClinicDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    writeDatabaseSync(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as ClinicDatabase;

  if (!Array.isArray(parsed.units)) parsed.units = [];
  if (!Array.isArray(parsed.patients)) parsed.patients = [];
  if (!Array.isArray(parsed.appointments)) parsed.appointments = [];
  if (!Array.isArray(parsed.waitingList)) parsed.waitingList = [];
  if (!Array.isArray(parsed.careRequests)) parsed.careRequests = [];
  if (!Array.isArray(parsed.medicalRecords)) parsed.medicalRecords = [];
  if (!Array.isArray(parsed.examAnalyses)) parsed.examAnalyses = [];
  if (!Array.isArray(parsed.odontograms)) parsed.odontograms = [];
  if (!Array.isArray(parsed.clinicalDocuments)) parsed.clinicalDocuments = [];
  if (!Array.isArray(parsed.financialTransactions)) parsed.financialTransactions = [];
  if (!Array.isArray(parsed.chatMessages)) parsed.chatMessages = [];
  if (!Array.isArray(parsed.whatsappTemplates) || parsed.whatsappTemplates.length === 0) {
    parsed.whatsappTemplates = createDefaultWhatsAppTemplates();
  }
  if (!Array.isArray(parsed.whatsappLogs)) parsed.whatsappLogs = [];
  if (!parsed.automations || typeof parsed.automations !== 'object') {
    parsed.automations = createDefaultAutomations();
  }
  if (!Array.isArray(parsed.auditLogs)) parsed.auditLogs = [];
  if (!Array.isArray(parsed.lgpdConsents)) parsed.lgpdConsents = [];
  if (!parsed.lgpdPolicy || typeof parsed.lgpdPolicy !== 'object') {
    parsed.lgpdPolicy = createDefaultLgpdPolicy(parsed.siteConfig?.email || undefined);
  }
  if (!Array.isArray(parsed.notifications)) parsed.notifications = [];

  if (!parsed.siteConfig || typeof parsed.siteConfig !== 'object') {
    parsed.siteConfig = createDefaultSiteConfig();
  } else {
    const defaults = createDefaultSiteConfig();
    parsed.siteConfig = {
      ...defaults,
      ...parsed.siteConfig,
      floatingButtons: parsed.siteConfig.floatingButtons || createDefaultFloatingButtons(),
    };
    if (parsed.siteConfig.clinicName === 'Medicina Pro') {
      parsed.siteConfig.clinicName = 'ClínicaPro';
    }
    if (parsed.siteConfig.tradeName === 'Medicina Pro') {
      parsed.siteConfig.tradeName = 'ClínicaPro';
    }
    if (
      parsed.siteConfig.legalName === 'Medicina Pro Serviços Médicos e Odontológicos Ltda.'
    ) {
      parsed.siteConfig.legalName = 'ClínicaPro Serviços Médicos e Odontológicos Ltda.';
    }
  }

  if (Array.isArray(parsed.staff)) {
    for (const member of parsed.staff) {
      if ((member.role as string) === 'admin') {
        member.role = 'developer';
      }
      if (!member.registrationStatus) {
        member.registrationStatus = 'validado';
      }
    }
  }
  if (Array.isArray(parsed.patients)) {
    for (const pat of parsed.patients) {
      if (!pat.protocolCode) {
        pat.protocolCode = generatePatientProtocolCode(parsed);
      }
    }
  }
  return parsed;
}

function writeDatabaseSync(db: ClinicDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = path.resolve(DATA_DIR, `medicina-pro.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}

export async function mutateDatabase<T>(fn: (db: ClinicDatabase) => T): Promise<T> {
  let result!: T;
  const task = writeQueue.then(() => {
    const db = ensureDatabase();
    result = fn(db);
    writeDatabaseSync(db);
  });
  writeQueue = task.catch(() => undefined);
  await task;
  return result;
}

export function readDatabase(): ClinicDatabase {
  return ensureDatabase();
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function collectExistingProtocols(db?: ClinicDatabase): Set<string> {
  const used = new Set<string>();
  if (!db) return used;
  for (const a of db.appointments || []) {
    if (a.protocolCode) used.add(a.protocolCode.toUpperCase());
  }
  for (const c of db.careRequests || []) {
    if (c.protocolCode) used.add(c.protocolCode.toUpperCase());
  }
  for (const p of db.patients || []) {
    if (p.protocolCode) used.add(p.protocolCode.toUpperCase());
  }
  for (const n of db.notifications || []) {
    if (n.protocolCode) used.add(n.protocolCode.toUpperCase());
  }
  return used;
}

function generateUniqueProtocolCode(prefix: 'CP' | 'SOL' | 'PAC', db?: ClinicDatabase): string {
  const used = collectExistingProtocols(db);
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const num = crypto.randomInt(100000, 999999);
    const code = `${prefix}-${year}-${num}`;
    if (!used.has(code)) {
      return code;
    }
  }
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

export function generateProtocolCode(db?: ClinicDatabase): string {
  return generateUniqueProtocolCode('CP', db);
}

export function generateRequestProtocolCode(db?: ClinicDatabase): string {
  return generateUniqueProtocolCode('SOL', db);
}

export function generatePatientProtocolCode(db?: ClinicDatabase): string {
  return generateUniqueProtocolCode('PAC', db);
}
