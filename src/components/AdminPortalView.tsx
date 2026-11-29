import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BellRing,
  Building2,
  Calendar,
  Clock,
  FileText,
  Globe,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/apiClient.ts';
import { applyClinicTheme } from '../lib/theme.ts';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  CareRequest,
  CareRequestStatus,
  ClinicUnit,
  ConfirmationNotification,
  Patient,
  PublicSiteConfig,
  WaitingListItem,
} from '../types.ts';
import {
  FinanceModuleTab,
  UnitsReportsAndAutomationsTab,
  WhatsAppAndChatTab,
} from './ClinicOperationsModules.tsx';
import { LgpdComplianceTab } from './LgpdComplianceTab.tsx';
import { InteractiveCalendar } from './InteractiveCalendar.tsx';
import { MedicalRecordWorkspace } from './MedicalRecordWorkspace.tsx';
import { OdontogramAndDocsTab } from './OdontogramAndDocsTab.tsx';
import { PatientsTab } from './PatientsTab.tsx';
import { PublicSiteEditorTab } from './PublicSiteEditorTab.tsx';
import { StaffManagementTab } from './StaffAndAuditTab.tsx';

interface AdminPortalViewProps {
  onBackToPublic: () => void;
}

type AdminTab =
  | 'agenda'
  | 'patients'
  | 'ehr'
  | 'odonto_docs'
  | 'finance'
  | 'comms'
  | 'units_reports'
  | 'site'
  | 'staff'
  | 'audit';

interface DoctorOption {
  id: string;
  name: string;
  specialty: string;
  crm: string;
}

interface DashboardMetrics {
  todayTotal: number;
  waitingCount: number;
  completedToday: number;
  confirmedToday: number;
  totalPatients: number;
  totalRecords: number | null;
  pendingRequests?: number;
}

const REQUEST_STATUS_DISPLAY: Record<
  CareRequestStatus,
  { label: string; badgeClass: string }
> = {
  pendente: { label: 'Pendente', badgeClass: 'text-amber-800 bg-amber-50 border-amber-200' },
  em_analise: { label: 'Em análise', badgeClass: 'text-sky-800 bg-sky-50 border-sky-200' },
  agendado: { label: 'Agendado', badgeClass: 'text-sky-800 bg-sky-50 border-sky-200' },
  concluido: { label: 'Concluído', badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  cancelado: { label: 'Cancelado', badgeClass: 'text-red-800 bg-red-50 border-red-200' },
};

const STATUS_DISPLAY: Record<
  AppointmentStatus,
  { label: string; badgeClass: string }
> = {
  agendado: { label: 'Agendado', badgeClass: 'text-slate-700 bg-slate-100 border-slate-200' },
  confirmado: { label: 'Confirmado', badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  aguardando: { label: 'Aguardando', badgeClass: 'text-amber-800 bg-amber-50 border-amber-200' },
  em_atendimento: {
    label: 'Em atendimento',
    badgeClass: 'text-sky-800 bg-sky-50 border-sky-200',
  },
  concluido: { label: 'Concluído', badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  cancelado: { label: 'Cancelado', badgeClass: 'text-red-800 bg-red-50 border-red-200' },
  falta: { label: 'Falta', badgeClass: 'text-slate-600 bg-slate-100 border-slate-200' },
};

const ROLE_NAME: Record<string, string> = {
  developer: 'Membro Desenvolvedor',
  owner: 'Proprietário',
  manager: 'Gerente',
  doctor: 'Médico(a)',
  dentist: 'Dentista',
  health_pro: 'Prof. de Saúde',
  reception: 'Recepção',
};

function formatDatePtBR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function AdminPortalView({ onBackToPublic }: AdminPortalViewProps) {
  const { user, logout, authFetch } = useAuth();
  const toast = useToast();
  const canAccessEhr =
    user?.role === 'developer' ||
    user?.role === 'owner' ||
    user?.role === 'doctor' ||
    user?.role === 'dentist' ||
    user?.role === 'health_pro';
  const canManageFinance =
    user?.role === 'developer' ||
    user?.role === 'owner' ||
    user?.role === 'manager' ||
    user?.role === 'reception';
  const canViewReports =
    user?.role === 'developer' || user?.role === 'owner' || user?.role === 'manager';
  const canEditSite = user?.role === 'developer';
  const canManageStaff = user?.role === 'developer';
  const canViewAudit =
    user?.role === 'developer' || user?.role === 'owner' || user?.role === 'manager';

  const [activeTab, setActiveTab] = useState<AdminTab>('agenda');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [careRequests, setCareRequests] = useState<CareRequest[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [units, setUnits] = useState<ClinicUnit[]>([]);
  const [waitingList, setWaitingList] = useState<WaitingListItem[]>([]);
  const [siteConfig, setSiteConfig] = useState<PublicSiteConfig | null>(null);
  const [notifications, setNotifications] = useState<ConfirmationNotification[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  // Filters & View Mode
  const [agendaView, setAgendaView] = useState<'calendar' | 'list' | 'day' | 'week'>('calendar');
  const [dateFilter, setDateFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // EHR & Odonto navigation state
  const [ehrPatientId, setEhrPatientId] = useState<string | undefined>(undefined);
  const [ehrAppointmentId, setEhrAppointmentId] = useState<string | undefined>(undefined);

  // New Appointment Modal
  const [aptModalOpen, setAptModalOpen] = useState(false);
  const [newAptPatientId, setNewAptPatientId] = useState('');
  const [newAptDoctorId, setNewAptDoctorId] = useState('');
  const [newAptUnitId, setNewAptUnitId] = useState('');
  const [newAptDate, setNewAptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newAptTime, setNewAptTime] = useState('09:00');
  const [newAptType, setNewAptType] = useState<AppointmentType>('Primeira Consulta');
  const [newAptOverbook, setNewAptOverbook] = useState(false);
  const [newAptNotes, setNewAptNotes] = useState('');
  const [newAptError, setNewAptError] = useState('');
  const [savingApt, setSavingApt] = useState(false);

  // Waiting List quick form
  const [waitPatientId, setWaitPatientId] = useState('');
  const [waitSpecialty, setWaitSpecialty] = useState('Clínica Médica');
  const [waitPriority, setWaitPriority] = useState<'Normal' | 'Prioritário'>('Normal');

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingData(true);
      try {
        const params = new URLSearchParams();
        if (dateFilter) params.set('date', dateFilter);
        if (doctorFilter !== 'all') params.set('doctorId', doctorFilter);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (searchQuery.trim()) params.set('q', searchQuery.trim());

        const [
          dashRes,
          aptRes,
          reqRes,
          patRes,
          docRes,
          notifRes,
          unitRes,
          wlRes,
          pubRes,
        ] = await Promise.all([
          authFetch('/api/admin/dashboard'),
          authFetch(`/api/admin/appointments?${params.toString()}`),
          authFetch('/api/admin/care-requests'),
          authFetch('/api/admin/patients'),
          authFetch('/api/admin/doctors'),
          authFetch('/api/admin/notifications'),
          authFetch('/api/admin/units'),
          authFetch('/api/admin/waiting-list'),
          apiFetch('/api/public/clinic'),
        ]);

        if (dashRes.ok) {
          const d = await dashRes.json();
          setMetrics(d.metrics);
        }
        if (aptRes.ok) {
          const a = await aptRes.json();
          setAppointments(a.appointments || []);
        }
        if (reqRes.ok) {
          const r = await reqRes.json();
          setCareRequests(r.careRequests || []);
        }
        if (patRes.ok) {
          const p = await patRes.json();
          const list = (p.patients || []) as Patient[];
          setPatients(list);
          setNewAptPatientId((prev) => prev || list[0]?.id || '');
          setWaitPatientId((prev) => prev || list[0]?.id || '');
        }
        if (docRes.ok) {
          const dr = await docRes.json();
          const list = (dr.doctors || []) as DoctorOption[];
          setDoctors(list);
          setNewAptDoctorId((prev) => prev || list[0]?.id || '');
        }
        if (notifRes.ok) {
          const n = await notifRes.json();
          setNotifications(n.notifications || []);
        }
        if (unitRes.ok) {
          const u = await unitRes.json();
          setUnits(u.units || []);
        }
        if (wlRes.ok) {
          const w = await wlRes.json();
          setWaitingList(w.waitingList || []);
        }
        if (pubRes.ok) {
          const pub = await pubRes.json();
          setSiteConfig(pub.siteConfig || null);
          applyClinicTheme(pub.siteConfig?.primaryColor, pub.siteConfig?.secondaryColor);
        }
        setLastSyncedAt(
          new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        );
      } finally {
        if (!silent) setLoadingData(false);
      }
    },
    [authFetch, dateFilter, doctorFilter, statusFilter, searchQuery],
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  // Poll every 8s so new online bookings appear automatically in the admin panel
  useEffect(() => {
    const id = window.setInterval(() => {
      void loadAll(true);
    }, 8000);
    return () => window.clearInterval(id);
  }, [loadAll]);

  async function handleStatusChange(appointmentId: string, status: AppointmentStatus) {
    const res = await authFetch(`/api/admin/appointments/${appointmentId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const statusText = STATUS_DISPLAY[status]?.label || status;
      toast.success(
        status === 'confirmado'
          ? 'Agendamento confirmado'
          : status === 'aguardando'
            ? 'Check-in registrado'
            : `Status atualizado: ${statusText}`,
      );
      await loadAll(true);
    } else {
      const errData = await res.json().catch(() => ({}));
      toast.error('Falha ao atualizar status', errData.error || 'Tente novamente.');
    }
  }

  async function handleUpdateAppointment(
    appointmentId: string,
    payload: {
      doctorId: string;
      unitId?: string;
      date: string;
      time: string;
      type: AppointmentType;
      status: AppointmentStatus;
      durationMin: number;
      isOverbook: boolean;
      notes: string;
    },
  ) {
    const res = await authFetch(`/api/admin/appointments/${appointmentId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error('Não foi possível salvar agendamento', data.error);
      throw new Error(data.error || 'Não foi possível atualizar o agendamento.');
    }
    toast.success(
      payload.status === 'confirmado'
        ? 'Agendamento editado e confirmado'
        : 'Agendamento atualizado com sucesso',
      `${formatDatePtBR(payload.date)} às ${payload.time}`,
    );
    await loadAll(true);
  }

  function handleQuickCreateSlot(date: string, time?: string, doctorId?: string) {
    setNewAptError('');
    setNewAptDate(date);
    if (time) setNewAptTime(time);
    if (doctorId) setNewAptDoctorId(doctorId);
    setAptModalOpen(true);
  }

  async function handleRequestStatusChange(requestId: string, status: CareRequestStatus) {
    const res = await authFetch(`/api/admin/care-requests/${requestId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success('Solicitação atualizada', `Status alterado para ${REQUEST_STATUS_DISPLAY[status]?.label || status}.`);
      await loadAll(true);
    } else {
      toast.error('Erro ao atualizar solicitação');
    }
  }

  async function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault();
    setNewAptError('');
    setSavingApt(true);
    try {
      const res = await authFetch('/api/admin/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientId: newAptPatientId,
          doctorId: newAptDoctorId,
          unitId: newAptUnitId || undefined,
          date: newAptDate,
          time: newAptTime,
          type: newAptType,
          isOverbook: newAptOverbook,
          notes: newAptNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNewAptError(data.error || 'Não foi possível criar o agendamento.');
        toast.error('Não foi possível criar agendamento', data.error);
        return;
      }
      setAptModalOpen(false);
      setNewAptNotes('');
      setNewAptOverbook(false);
      toast.success(
        'Agendamento criado e confirmado',
        `${formatDatePtBR(newAptDate)} às ${newAptTime}`,
      );
      await loadAll(true);
    } catch {
      setNewAptError('Erro de comunicação ao criar agendamento.');
      toast.error('Erro de comunicação ao criar agendamento');
    } finally {
      setSavingApt(false);
    }
  }

  async function handleAddWaitingList(e: React.FormEvent) {
    e.preventDefault();
    if (!waitPatientId) return;
    const res = await authFetch('/api/admin/waiting-list', {
      method: 'POST',
      body: JSON.stringify({
        patientId: waitPatientId,
        specialty: waitSpecialty,
        priority: waitPriority,
      }),
    });
    if (res.ok) {
      toast.success('Paciente adicionado à lista de espera');
      await loadAll(true);
    } else {
      toast.error('Erro ao adicionar na lista de espera');
    }
  }

  async function handleWaitingStatus(id: string, status: WaitingListItem['status']) {
    const res = await authFetch(`/api/admin/waiting-list/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.info('Lista de espera atualizada');
      await loadAll(true);
    }
  }

  function openPatientEhr(patientId: string, appointmentId?: string) {
    if (!canAccessEhr) return;
    setEhrPatientId(patientId);
    setEhrAppointmentId(appointmentId);
    setActiveTab('ehr');
    setSidebarOpen(false);
  }

  function openPatientOdontoDocs(patientId: string) {
    if (!canAccessEhr) return;
    setEhrPatientId(patientId);
    setActiveTab('odonto_docs');
    setSidebarOpen(false);
  }

  const brandName = siteConfig?.tradeName || siteConfig?.clinicName || 'ClínicaPro';

  useEffect(() => {
    document.title = `${brandName} — Painel Administrativo`;
  }, [brandName]);

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
    {
      id: 'agenda',
      label: 'Agenda & Recepção',
      icon: <Calendar className="w-4 h-4" aria-hidden="true" />,
      visible: true,
    },
    {
      id: 'patients',
      label: 'Pacientes',
      icon: <Users className="w-4 h-4" aria-hidden="true" />,
      visible: true,
    },
    {
      id: 'ehr',
      label: 'Prontuários & IA',
      icon: <FileText className="w-4 h-4" aria-hidden="true" />,
      visible: canAccessEhr,
    },
    {
      id: 'odonto_docs',
      label: 'Odonto & Docs PDF',
      icon: <Stethoscope className="w-4 h-4" aria-hidden="true" />,
      visible: canAccessEhr,
    },
    {
      id: 'finance',
      label: 'Financeiro & PIX',
      icon: <Wallet className="w-4 h-4" aria-hidden="true" />,
      visible: canManageFinance,
    },
    {
      id: 'comms',
      label: 'WhatsApp & Chat',
      icon: <MessageSquare className="w-4 h-4" aria-hidden="true" />,
      visible: true,
    },
    {
      id: 'units_reports',
      label: 'Unidades & Relatórios',
      icon: <Building2 className="w-4 h-4" aria-hidden="true" />,
      visible: canViewReports,
    },
    {
      id: 'site',
      label: 'Site & White Label',
      icon: <Globe className="w-4 h-4" aria-hidden="true" />,
      visible: canEditSite,
    },
    {
      id: 'staff',
      label: 'Equipe & Acessos',
      icon: <Activity className="w-4 h-4" aria-hidden="true" />,
      visible: canManageStaff,
    },
    {
      id: 'audit',
      label: 'Conformidade LGPD',
      icon: <ShieldCheck className="w-4 h-4" aria-hidden="true" />,
      visible: canViewAudit,
    },
  ];

  const tabTitles: Record<AdminTab, string> = {
    agenda: 'Agenda Inteligente & Recepção',
    patients: 'Cadastro Completo de Pacientes',
    ehr: 'Prontuários Eletrônicos & IA Clínica',
    odonto_docs: 'Odontograma Digital & Documentos PDF',
    finance: 'Financeiro da Clínica & Pagamentos',
    comms: 'WhatsApp Clínico & Chat Interno',
    units_reports: 'Unidades, Relatórios & Automações',
    site: 'White Label & Editor do Site Público',
    staff: 'Equipe, Conselhos Profissionais & Acessos',
    audit: 'Conformidade LGPD, Consentimentos & Auditoria Legal',
  };

  return (
    <div className="min-h-screen bg-slate-50/60 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200/80 flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {siteConfig?.logoUrl && (
                <img
                  src={siteConfig.logoUrl}
                  alt={brandName}
                  className="w-7 h-7 rounded-md object-contain shrink-0"
                />
              )}
              <span className="text-lg font-bold tracking-tight text-slate-900 font-display truncate">
                {brandName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Fechar menu"
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav aria-label="Menu do painel" className="p-3 space-y-1">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-sky-50 text-[#0284C7]'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{user?.name}</p>
            <p className="text-slate-500 truncate">
              {user ? ROLE_NAME[user.role] : ''}
              {user?.crm ? ` · ${user.crm}` : ''}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onBackToPublic}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              Site Público
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Encerrar Sessão
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb Header */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir navegação"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm font-medium text-slate-900 truncate">
              <span className="text-slate-400 hidden sm:inline">{brandName} / </span>
              {tabTitles[activeTab]}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadAll(false)}
              title="Atualizar dados"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Atualizar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNewAptError('');
                setAptModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Novo Agendamento</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto space-y-8">
          {activeTab === 'agenda' && (
            <>
              {/* Metrics Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
                  <p className="text-xs text-slate-500">Consultas Hoje</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {metrics?.todayTotal ?? 0}
                  </p>
                </div>
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
                  <p className="text-xs text-slate-500">Solicitações Pendentes</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-600 tabular-nums">
                    {metrics?.pendingRequests ?? 0}
                  </p>
                </div>
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
                  <p className="text-xs text-slate-500">Atendimentos Concluídos</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-600 tabular-nums">
                    {metrics?.completedToday ?? 0}
                  </p>
                </div>
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
                  <p className="text-xs text-slate-500">Pacientes Cadastrados</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {metrics?.totalPatients ?? 0}
                  </p>
                </div>
              </div>

              {/* Solicitações de Atendimento (Triagem Pública) */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Solicitações de Atendimento Recebidas
                    </h2>
                    <p className="text-xs text-slate-500">
                      Pedidos enviados pelos pacientes através do site público.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {careRequests.length} solicitações
                  </span>
                </div>

                {careRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Nenhuma solicitação de atendimento recebida até o momento.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {careRequests.map((reqItem) => {
                      const rst = REQUEST_STATUS_DISPLAY[reqItem.status];
                      return (
                        <div
                          key={reqItem.id}
                          className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {reqItem.protocolCode} · {reqItem.urgency}
                              </p>
                              <p className="text-sm font-semibold text-slate-900 mt-0.5">
                                {reqItem.patientName}
                              </p>
                              <p className="text-slate-600 font-mono tabular-nums">
                                {reqItem.patientPhone} · {reqItem.patientEmail}
                              </p>
                            </div>
                            <select
                              aria-label={`Status da solicitação ${reqItem.protocolCode}`}
                              value={reqItem.status}
                              onChange={(e) =>
                                void handleRequestStatusChange(
                                  reqItem.id,
                                  e.target.value as CareRequestStatus,
                                )
                              }
                              className={`px-2 py-1 text-xs font-medium border rounded-md ${rst.badgeClass}`}
                            >
                              <option value="pendente">Pendente</option>
                              <option value="em_analise">Em análise</option>
                              <option value="agendado">Agendado</option>
                              <option value="concluido">Concluído</option>
                              <option value="cancelado">Cancelado</option>
                            </select>
                          </div>

                          <div className="text-slate-700 space-y-1">
                            <p>
                              <span className="font-medium">Área:</span> {reqItem.specialty} ·{' '}
                              <span className="font-medium">Preferência:</span>{' '}
                              {reqItem.preferredDate
                                ? `${formatDatePtBR(reqItem.preferredDate)} (${reqItem.preferredPeriod})`
                                : reqItem.preferredPeriod}
                            </p>
                            <p className="text-slate-600 bg-white border border-slate-200 rounded p-2">
                              {reqItem.notes}
                            </p>
                          </div>

                          {canAccessEhr && (
                            <div className="pt-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => openPatientEhr(reqItem.patientId)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                Abrir Prontuário
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Online Booking Receipts */}
              {notifications.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BellRing className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                      <h2 className="text-sm font-semibold text-slate-900">
                        Comprovantes de Agendamento Online
                      </h2>
                    </div>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {notifications.length} registrados
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {notifications.slice(0, 2).map((n) => (
                      <div
                        key={n.id}
                        className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#0284C7]">
                            {n.protocolCode}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {new Date(n.sentAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-slate-700">{n.message}</p>
                        <p className="text-[11px] text-slate-500">
                          {n.channel} · {n.recipientEmail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Fila de Atendimento (Recepção / Consultório) */}
              {(() => {
                const queueItems = appointments.filter(
                  (a) =>
                    (unitFilter === 'all' || a.unitId === unitFilter) &&
                    (a.status === 'aguardando' || a.status === 'em_atendimento'),
                );
                if (queueItems.length === 0) return null;
                return (
                  <div className="bg-white border border-sky-200 rounded-2xl p-5 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                        <h2 className="text-sm font-semibold text-slate-900">
                          Fila de Atendimento em Tempo Real
                        </h2>
                      </div>
                      <span className="text-xs font-mono text-[#0284C7] tabular-nums">
                        {queueItems.length} paciente(s)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {queueItems.map((q) => (
                        <div
                          key={q.id}
                          className="p-3.5 bg-sky-50/50 border border-sky-100 rounded-xl flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {q.patientNameSnapshot}
                            </p>
                            <p className="text-slate-600 truncate">
                              {q.time} · {q.doctorNameSnapshot}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {q.status === 'aguardando' && (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(q.id, 'em_atendimento')}
                                className="px-2.5 py-1.5 font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg"
                              >
                                Chamar
                              </button>
                            )}
                            {q.status === 'em_atendimento' && (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(q.id, 'concluido')}
                                className="px-2.5 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                              >
                                Finalizar
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Filters & View Switcher */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
                    {(
                      [
                        ['calendar', 'Calendário Interativo'],
                        ['list', 'Lista Geral'],
                        ['day', 'Visão Diária'],
                        ['week', 'Visão Semanal'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setAgendaView(mode)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                          agendaView === mode
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {(dateFilter ||
                    doctorFilter !== 'all' ||
                    unitFilter !== 'all' ||
                    statusFilter !== 'all' ||
                    searchQuery.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFilter('');
                        setDoctorFilter('all');
                        setUnitFilter('all');
                        setStatusFilter('all');
                        setSearchQuery('');
                      }}
                      className="text-xs font-medium text-[#0284C7] hover:underline"
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar paciente ou protocolo..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-[#0EA5E9]"
                    />
                  </div>
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <select
                    value={doctorFilter}
                    onChange={(e) => setDoctorFilter(e.target.value)}
                    className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="all">Todos os profissionais</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={unitFilter}
                    onChange={(e) => setUnitFilter(e.target.value)}
                    className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="all">Todas as unidades</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="all">Todos os status</option>
                    <option value="agendado">Agendado</option>
                    <option value="confirmado">Confirmado</option>
                    <option value="aguardando">Aguardando</option>
                    <option value="em_atendimento">Em atendimento</option>
                    <option value="concluido">Concluído</option>
                    <option value="cancelado">Cancelado</option>
                    <option value="falta">Falta</option>
                  </select>
                </div>
              </div>

              {/* Appointments Views */}
              {loadingData ? (
                <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ) : (() => {
                const todayIso = dateFilter || new Date().toISOString().slice(0, 10);
                const weekEndDate = new Date(`${todayIso}T12:00:00`);
                weekEndDate.setDate(weekEndDate.getDate() + 6);
                const weekEndIso = weekEndDate.toISOString().slice(0, 10);

                const filteredAppointments = appointments.filter((a) => {
                  if (unitFilter !== 'all' && a.unitId !== unitFilter) return false;
                  if (agendaView === 'day' && a.date !== todayIso) return false;
                  if (agendaView === 'week' && (a.date < todayIso || a.date > weekEndIso)) {
                    return false;
                  }
                  return true;
                });

                return (
                <>
                  {agendaView === 'calendar' && (
                    <InteractiveCalendar
                      appointments={appointments}
                      doctors={doctors}
                      units={units}
                      selectedDoctorFilter={doctorFilter}
                      selectedUnitFilter={unitFilter}
                      canAccessEhr={canAccessEhr}
                      lastSyncedAt={lastSyncedAt}
                      onStatusChange={handleStatusChange}
                      onUpdateAppointment={handleUpdateAppointment}
                      onQuickCreateSlot={handleQuickCreateSlot}
                      onOpenEhr={openPatientEhr}
                      onRefresh={() => loadAll(true)}
                    />
                  )}

                  {agendaView === 'week' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                      {Array.from({ length: 7 }, (_, i) => {
                        const d = new Date(`${todayIso}T12:00:00`);
                        d.setDate(d.getDate() + i);
                        const iso = d.toISOString().slice(0, 10);
                        const dayItems = filteredAppointments.filter((a) => a.date === iso);
                        return (
                          <div
                            key={iso}
                            className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                              <span className="text-xs font-semibold text-slate-900 font-mono">
                                {formatDatePtBR(iso).slice(0, 5)}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500">
                                {dayItems.length}
                              </span>
                            </div>
                            <div className="space-y-1.5 max-h-36 overflow-y-auto">
                              {dayItems.length === 0 ? (
                                <p className="text-[11px] text-slate-400">Livre</p>
                              ) : (
                                dayItems.map((item) => (
                                  <div
                                    key={item.id}
                                    className="p-1.5 rounded bg-sky-50/70 border border-sky-100 text-[11px]"
                                  >
                                    <p className="font-mono font-semibold text-[#0284C7]">
                                      {item.time}
                                    </p>
                                    <p className="font-medium text-slate-900 truncate">
                                      {item.patientNameSnapshot}
                                    </p>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {agendaView !== 'calendar' && (
                  <>
                  <div className="hidden lg:block bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                          <th className="py-3 px-4">Data / Hora</th>
                          <th className="py-3 px-4">Paciente</th>
                          <th className="py-3 px-4">Médico / Tipo</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredAppointments.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-500">
                              Nenhum agendamento encontrado para os filtros atuais.
                            </td>
                          </tr>
                        ) : (
                          filteredAppointments.map((apt) => {
                            const st = STATUS_DISPLAY[apt.status];
                            return (
                              <tr key={apt.id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-mono text-xs tabular-nums">
                                  <p className="font-semibold text-slate-900">
                                    {formatDatePtBR(apt.date)} · {apt.time}
                                  </p>
                                  <p className="text-slate-500">
                                    {apt.protocolCode} ·{' '}
                                    {apt.source === 'publico' ? 'Online' : 'Recepção'}
                                  </p>
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-medium text-slate-900">
                                    {apt.patientNameSnapshot}
                                  </p>
                                  <p className="text-xs font-mono text-slate-500 tabular-nums">
                                    {apt.patientPhoneSnapshot}
                                  </p>
                                </td>
                                <td className="py-3 px-4 text-xs">
                                  <p className="font-medium text-slate-800">
                                    {apt.doctorNameSnapshot}
                                  </p>
                                  <p className="text-slate-500">
                                    {apt.specialty} · {apt.type}
                                  </p>
                                </td>
                                <td className="py-3 px-4">
                                  <select
                                    aria-label={`Alterar status de ${apt.patientNameSnapshot}`}
                                    value={apt.status}
                                    onChange={(e) =>
                                      void handleStatusChange(
                                        apt.id,
                                        e.target.value as AppointmentStatus,
                                      )
                                    }
                                    className={`px-2.5 py-1 text-xs font-medium border rounded-md ${st.badgeClass}`}
                                  >
                                    <option value="agendado">Agendado</option>
                                    <option value="confirmado">Confirmado</option>
                                    <option value="aguardando">Aguardando</option>
                                    <option value="em_atendimento">Em atendimento</option>
                                    <option value="concluido">Concluído</option>
                                    <option value="cancelado">Cancelado</option>
                                    <option value="falta">Falta</option>
                                  </select>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    {apt.status === 'agendado' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleStatusChange(apt.id, 'confirmado')}
                                        className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                                      >
                                        Confirmar
                                      </button>
                                    )}
                                    {(apt.status === 'agendado' || apt.status === 'confirmado') && (
                                      <button
                                        type="button"
                                        onClick={() => void handleStatusChange(apt.id, 'aguardando')}
                                        className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg whitespace-nowrap"
                                      >
                                        Check-in
                                      </button>
                                    )}
                                    {canAccessEhr && (
                                      <button
                                        type="button"
                                        onClick={() => openPatientEhr(apt.patientId, apt.id)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg whitespace-nowrap transition-colors"
                                      >
                                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                        Abrir Prontuário
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile / Tablet Stacked Appointment Cards */}
                  <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredAppointments.length === 0 ? (
                      <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
                        Nenhum agendamento encontrado.
                      </div>
                    ) : (
                      filteredAppointments.map((apt) => {
                        const st = STATUS_DISPLAY[apt.status];
                        return (
                          <div
                            key={apt.id}
                            className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {formatDatePtBR(apt.date)} · {apt.time}
                                </p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  {apt.protocolCode} ·{' '}
                                  {apt.source === 'publico' ? 'Online' : 'Recepção'}
                                </p>
                              </div>
                              <select
                                aria-label={`Status de ${apt.patientNameSnapshot}`}
                                value={apt.status}
                                onChange={(e) =>
                                  void handleStatusChange(
                                    apt.id,
                                    e.target.value as AppointmentStatus,
                                  )
                                }
                                className={`px-2 py-1 text-xs font-medium border rounded-md ${st.badgeClass}`}
                              >
                                <option value="agendado">Agendado</option>
                                <option value="confirmado">Confirmado</option>
                                <option value="aguardando">Aguardando</option>
                                <option value="em_atendimento">Em atendimento</option>
                                <option value="concluido">Concluído</option>
                                <option value="cancelado">Cancelado</option>
                                <option value="falta">Falta</option>
                              </select>
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {apt.patientNameSnapshot}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">
                                {apt.doctorNameSnapshot} · {apt.type}
                              </p>
                            </div>
                            <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                              {apt.status === 'agendado' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(apt.id, 'confirmado')}
                                  className="flex-1 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 rounded-lg"
                                >
                                  Confirmar
                                </button>
                              )}
                              {(apt.status === 'agendado' || apt.status === 'confirmado') && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(apt.id, 'aguardando')}
                                  className="flex-1 py-2 text-xs font-medium text-amber-800 bg-amber-50 rounded-lg"
                                >
                                  Fazer Check-in
                                </button>
                              )}
                              {canAccessEhr && (
                                <button
                                  type="button"
                                  onClick={() => openPatientEhr(apt.patientId, apt.id)}
                                  className="flex-1 py-2 text-xs font-medium text-[#0284C7] bg-sky-50 rounded-lg"
                                >
                                  Abrir Prontuário
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  </>
                  )}
                </>
                );
              })()}
                  {/* Waiting List */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-3">
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                      <Clock className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Lista de Espera Inteligente
                      </h3>
                    </div>
                    <form onSubmit={handleAddWaitingList} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={waitPatientId}
                        onChange={(e) => setWaitPatientId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg sm:col-span-2"
                      >
                        <option value="">Selecionar paciente...</option>
                        {patients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={waitSpecialty}
                        onChange={(e) => setWaitSpecialty(e.target.value)}
                        placeholder="Especialidade"
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                      <div className="flex gap-1.5">
                        <select
                          value={waitPriority}
                          onChange={(e) =>
                            setWaitPriority(e.target.value as 'Normal' | 'Prioritário')
                          }
                          className="flex-1 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="Normal">Normal</option>
                          <option value="Prioritário">Prioritário</option>
                        </select>
                        <button
                          type="submit"
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {waitingList.length === 0 ? (
                        <p className="text-xs text-slate-500">Lista de espera vazia.</p>
                      ) : (
                        waitingList.map((w) => (
                          <div
                            key={w.id}
                            className="p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate">
                                {w.patientName} · {w.specialty}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {w.priority} · {w.patientPhone}
                              </p>
                            </div>
                            <select
                              value={w.status}
                              onChange={(e) =>
                                void handleWaitingStatus(
                                  w.id,
                                  e.target.value as WaitingListItem['status'],
                                )
                              }
                              className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md"
                            >
                              <option value="aguardando">Aguardando</option>
                              <option value="chamado">Chamado</option>
                              <option value="agendado">Agendado</option>
                              <option value="removido">Removido</option>
                            </select>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
            </>
          )}

          {activeTab === 'patients' && (
            <PatientsTab
              patients={patients}
              onRefresh={() => void loadAll(true)}
              onOpenEhr={(pid) => openPatientEhr(pid)}
            />
          )}

          {activeTab === 'ehr' && canAccessEhr && (
            <MedicalRecordWorkspace
              patients={patients}
              siteConfig={siteConfig}
              initialPatientId={ehrPatientId}
              initialAppointmentId={ehrAppointmentId}
              onRecordSaved={() => void loadAll(true)}
              onOpenOdontoDocs={(pid) => openPatientOdontoDocs(pid)}
            />
          )}

          {activeTab === 'odonto_docs' && canAccessEhr && (
            <OdontogramAndDocsTab
              patients={patients}
              siteConfig={siteConfig}
              initialPatientId={ehrPatientId}
            />
          )}

          {activeTab === 'finance' && canManageFinance && (
            <FinanceModuleTab patients={patients} units={units} />
          )}

          {activeTab === 'comms' && (
            <WhatsAppAndChatTab
              patients={patients}
              appointments={appointments}
              clinicName={brandName}
            />
          )}

          {activeTab === 'units_reports' && canViewReports && (
            <UnitsReportsAndAutomationsTab
              units={units}
              appointments={appointments}
              onUnitsUpdated={() => void loadAll(true)}
            />
          )}

          {activeTab === 'site' && canEditSite && (
            <PublicSiteEditorTab
              onPreviewPublicSite={onBackToPublic}
              onSiteConfigUpdated={() => void loadAll(true)}
              onDoctorsUpdated={() => void loadAll(true)}
            />
          )}

          {activeTab === 'staff' && canManageStaff && (
            <StaffManagementTab onStaffUpdated={() => void loadAll(true)} />
          )}

          {activeTab === 'audit' && canViewAudit && (
            <LgpdComplianceTab onRefreshPatients={() => void loadAll(true)} />
          )}
        </main>

        <footer className="no-print border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 mt-auto">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} {brandName} · Ambiente Administrativo Restrito</span>
            <span>
              Sistema desenvolvido por{' '}
              <span className="font-semibold text-slate-700 tracking-tight">Synapse Automação</span>
            </span>
          </div>
        </footer>
      </div>

      {/* Walk-in / Reception New Appointment Modal */}
      {aptModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200/80 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Novo Agendamento Interno
              </h3>
              <button
                type="button"
                onClick={() => setAptModalOpen(false)}
                aria-label="Fechar"
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Paciente *</label>
                <select
                  required
                  value={newAptPatientId}
                  onChange={(e) => setNewAptPatientId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {patients.length === 0 ? (
                    <option value="">Cadastre um paciente primeiro na aba Pacientes</option>
                  ) : (
                    patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.phone})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Médico *</label>
                <select
                  required
                  value={newAptDoctorId}
                  onChange={(e) => setNewAptDoctorId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {doctors.length === 0 ? (
                    <option value="">Nenhum profissional clínico cadastrado no momento</option>
                  ) : (
                    doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} — {d.specialty}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={newAptDate}
                    onChange={(e) => setNewAptDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Horário *</label>
                  <select
                    value={newAptTime}
                    onChange={(e) => setNewAptTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  >
                    {[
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
                    ].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
                  <select
                    value={newAptType}
                    onChange={(e) => setNewAptType(e.target.value as AppointmentType)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Primeira Consulta">Primeira Consulta</option>
                    <option value="Retorno">Retorno</option>
                    <option value="Exame">Exame</option>
                    <option value="Urgência">Urgência</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unidade</label>
                  <select
                    value={newAptUnitId}
                    onChange={(e) => setNewAptUnitId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Matriz (Padrão)</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAptOverbook}
                  onChange={(e) => setNewAptOverbook(e.target.checked)}
                  className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                />
                Registrar como Encaixe (Overbooking)
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Observações da Recepção
                </label>
                <textarea
                  rows={2}
                  value={newAptNotes}
                  onChange={(e) => setNewAptNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {newAptError && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {newAptError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAptModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingApt}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
                >
                  {savingApt ? 'Registrando...' : 'Confirmar Agendamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
