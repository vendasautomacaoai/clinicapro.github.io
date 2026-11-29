export type StaffRole =
  | 'developer'
  | 'owner'
  | 'manager'
  | 'doctor'
  | 'dentist'
  | 'health_pro'
  | 'reception';

export type AppointmentStatus =
  | 'agendado'
  | 'confirmado'
  | 'aguardando'
  | 'em_atendimento'
  | 'concluido'
  | 'cancelado'
  | 'falta';

export type AppointmentType = 'Primeira Consulta' | 'Retorno' | 'Exame' | 'Urgência';

export type CareRequestStatus =
  | 'pendente'
  | 'em_analise'
  | 'agendado'
  | 'concluido'
  | 'cancelado';

export interface CareRequest {
  id: string;
  protocolCode: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  specialty: string;
  preferredDate?: string;
  preferredPeriod: 'Manhã' | 'Tarde' | 'Qualquer horário';
  urgency: 'Rotina' | 'Prioritário';
  notes: string;
  status: CareRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicUnit {
  id: string;
  name: string;
  address: string;
  phone: string;
  hours: string;
  active: boolean;
  createdAt: string;
}

export interface PublicDoctor {
  id: string;
  name: string;
  specialty: string;
  crm: string;
  bio: string;
  avatarUrl: string;
  consultationDurationMin: number;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  specialty?: string;
  crm?: string;
  councilType?: 'CRM' | 'CRO' | 'Outro';
  councilUf?: string;
  rqe?: string;
  cpf?: string;
  phone?: string;
  professionalAddress?: string;
  scheduleHours?: string;
  signatureText?: string;
  registrationStatus?: 'validado' | 'pendente' | 'suspenso';
  unitId?: string;
  bio?: string;
  avatarUrl?: string;
  consultationDurationMin?: number;
  isPublicDoctor?: boolean;
  active: boolean;
  createdAt: string;
}

export interface PatientAttachment {
  id: string;
  name: string;
  category: 'Exame' | 'Documento' | 'Fotografia' | 'PDF';
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface Patient {
  id: string;
  protocolCode?: string;
  fullName: string;
  cpf: string;
  rg?: string;
  birthDate: string;
  sex?: 'Feminino' | 'Masculino' | 'Outro' | 'Não informado';
  phone: string;
  whatsapp?: string;
  email: string;
  address: string;
  legalGuardian?: string;
  insurance: string;
  cardNumber?: string;
  emergencyContact: string;
  bloodType: string;
  allergies: string[];
  medicationsInUse?: string[];
  chronicConditions: string[];
  medicalHistory?: string;
  dentalHistory?: string;
  notes?: string;
  attachments?: PatientAttachment[];
  consentAcceptedAt?: string;
  lgpdConsentStatus?: 'pendente' | 'ativo' | 'revogado';
  lgpdTermVersion?: string;
  lgpdSensitiveHealthConsent?: boolean;
  lgpdCommunicationsConsent?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  id: string;
  protocolCode: string;
  patientId: string;
  patientNameSnapshot: string;
  patientPhoneSnapshot: string;
  doctorId: string;
  doctorNameSnapshot: string;
  specialty: string;
  unitId?: string;
  unitNameSnapshot?: string;
  date: string;
  time: string;
  durationMin?: number;
  isOverbook?: boolean;
  type: AppointmentType;
  status: AppointmentStatus;
  notes: string;
  source: 'publico' | 'recepcao';
  createdAt: string;
  updatedAt: string;
}

export interface WaitingListItem {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  doctorId?: string;
  preferredPeriod: 'Manhã' | 'Tarde' | 'Qualquer horário';
  priority: 'Normal' | 'Prioritário';
  notes: string;
  status: 'aguardando' | 'chamado' | 'agendado' | 'removido';
  createdAt: string;
}

export interface VitalSigns {
  bpSystolic?: number;
  bpDiastolic?: number;
  heartRate?: number;
  tempC?: number;
  weightKg?: number;
  heightCm?: number;
  spo2?: number;
}

export interface MedicalRecordAddendum {
  id: string;
  authorId: string;
  authorName: string;
  authorCrm: string;
  content: string;
  createdAt: string;
}

export interface MedicalRecord {
  id: string;
  patientId: string;
  appointmentId?: string;
  doctorId: string;
  doctorNameSnapshot: string;
  doctorCrmSnapshot: string;
  date: string;
  status?: 'rascunho' | 'finalizado';
  chiefComplaint: string;
  hpi: string;
  personalHistory?: string;
  familyHistory?: string;
  physicalExam: string;
  dentalExam?: string;
  vitals: VitalSigns;
  diagnosis: string;
  icd10Code: string;
  carePlan?: string;
  prescription: string;
  examRequests: string;
  clinicalNotes: string;
  soap?: {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
  };
  addendums?: MedicalRecordAddendum[];
  signedAt: string;
  updatedAt: string;
}

export interface ExamAnalysisRecord {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  examType: string;
  fileName: string;
  mimeType: string;
  extractedSummary: string;
  outOfRangeFindings: string[];
  comparisonNotes: string;
  limitations: string;
  suggestedEvaluationPoints: string[];
  disclaimer: string;
  createdAt: string;
}

export type ToothCondition =
  | 'higido'
  | 'carie'
  | 'restauracao'
  | 'canal'
  | 'coroa'
  | 'implante'
  | 'extracao';

export interface DentalTreatmentItem {
  id: string;
  toothNumber: number;
  procedure: string;
  valueCents: number;
  status: 'planejado' | 'em_andamento' | 'concluido';
  date: string;
  notes?: string;
}

export interface DentalOdontogram {
  patientId: string;
  teeth: Record<number, { condition: ToothCondition; notes?: string }>;
  treatments: DentalTreatmentItem[];
  updatedAt: string;
  updatedBy: string;
}

export type ClinicalDocumentType =
  | 'Receita médica'
  | 'Receita odontológica'
  | 'Atestado médico'
  | 'Declaração de comparecimento'
  | 'Declaração odontológica'
  | 'Relatório clínico'
  | 'Solicitação de exames'
  | 'Encaminhamento'
  | 'Orientações ao paciente';

export interface ClinicalDocument {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  doctorRegister: string;
  doctorSpecialty: string;
  type: ClinicalDocumentType;
  title: string;
  content: string;
  releasedToPatient: boolean;
  signedAt: string;
  verificationCode: string;
}

export type FinancialEntryKind = 'receita' | 'despesa';
export type PaymentMethod = 'PIX' | 'Cartão Crédito' | 'Cartão Débito' | 'Boleto' | 'Convênio' | 'Dinheiro';
export type FinancialStatus = 'pendente' | 'pago' | 'reembolsado' | 'cancelado';

export interface FinancialTransaction {
  id: string;
  kind: FinancialEntryKind;
  description: string;
  category: string;
  amountCents: number;
  method: PaymentMethod;
  status: FinancialStatus;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  unitId?: string;
  unitName?: string;
  date: string;
  pixPayload?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InternalChatMessage {
  id: string;
  channel: 'Geral' | 'Recepção' | 'Corpo Clínico' | 'Administração';
  senderId: string;
  senderName: string;
  senderRole: StaffRole;
  content: string;
  attachmentName?: string;
  createdAt: string;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  category: 'Confirmação' | 'Lembrete' | 'Pagamento' | 'Pós-consulta' | 'Atendimento';
  body: string;
}

export interface WhatsAppMessageLog {
  id: string;
  patientId?: string;
  recipientName: string;
  recipientPhone: string;
  templateName: string;
  message: string;
  status: 'enviado_api' | 'link_manual' | 'erro';
  detail?: string;
  sentBy: string;
  sentAt: string;
}

export interface AutomationSettings {
  appointmentConfirmation: boolean;
  reminders24h: boolean;
  waitlistAutoNotify: boolean;
  returnNotices: boolean;
  postConsultFollowUp: boolean;
  pendingPaymentAlerts: boolean;
  birthdayGreetingsWithConsent: boolean;
  internalAdminAlerts: boolean;
}


export type LgpdConsentScope =
  | 'coleta_dados_cadastrais'
  | 'dados_sensiveis_saude'
  | 'teleatendimento_ia'
  | 'comunicacoes_clinicas';

export interface LgpdConsentRecord {
  id: string;
  patientId: string;
  patientNameSnapshot: string;
  patientProtocolSnapshot?: string;
  termVersion: string;
  purpose: string;
  legalBasis: string;
  scopes: LgpdConsentScope[];
  status: 'ativo' | 'revogado';
  channel: 'site_publico' | 'portal_paciente' | 'recepcao' | 'prontuario_ia';
  collectedBy: string;
  ipAddress?: string;
  userAgent?: string;
  grantedAt: string;
  revokedAt?: string;
  revocationReason?: string;
}

export interface LgpdPolicyConfig {
  dpoName: string;
  dpoEmail: string;
  termVersion: string;
  retentionYears: number;
  policySummary: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: StaffRole | 'patient';
  action: string;
  targetType:
    | 'medical_record'
    | 'patient'
    | 'appointment'
    | 'care_request'
    | 'staff'
    | 'auth'
    | 'site_config'
    | 'document'
    | 'financial'
    | 'exam_ai'
    | 'odontogram'
    | 'unit'
    | 'chat'
    | 'whatsapp'
    | 'lgpd_consent';
  targetId: string;
  summary: string;
  legalBasis?: string;
  ipAddress?: string;
  patientId?: string;
}

export interface PublicMetricItem {
  value: string;
  label: string;
}

export interface PublicSpecialtyItem {
  title: string;
  description: string;
}

export interface FloatingButtonItem {
  enabled: boolean;
  label: string;
  url: string;
  message?: string;
}

export interface FloatingButtonsConfig {
  position: 'right' | 'left';
  whatsapp: FloatingButtonItem;
  instagram: FloatingButtonItem;
}

export interface PublicSiteConfig {
  clinicName: string;
  tradeName?: string;
  legalName?: string;
  cnpj?: string;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  email?: string;
  website?: string;
  technicalDirector?: string;
  technicalDirectorRegister?: string;
  documentFooterText?: string;
  address: string;
  phone: string;
  hours: string;
  heroKicker: string;
  heroTitle: string;
  heroDescription: string;
  metrics: PublicMetricItem[];
  specialtiesHeading: string;
  specialtiesSubheading: string;
  facilityKicker: string;
  facilityTitle: string;
  facilityDescription: string;
  specialtiesList: PublicSpecialtyItem[];
  doctorsHeading: string;
  doctorsSubheading: string;
  footerPrivacyNote: string;
  floatingButtons?: FloatingButtonsConfig;
}

export interface PublicClinicResponse {
  clinicName: string;
  address: string;
  phone: string;
  hours: string;
  specialties: string[];
  doctors: PublicDoctor[];
  siteConfig: PublicSiteConfig;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  crm?: string;
  specialty?: string;
}

export interface ConfirmationNotification {
  id: string;
  appointmentId: string;
  protocolCode: string;
  recipientName: string;
  recipientEmail: string;
  recipientPhone: string;
  channel: string;
  subject: string;
  message: string;
  sentAt: string;
}
