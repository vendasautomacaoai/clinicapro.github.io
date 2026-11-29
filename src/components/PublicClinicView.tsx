import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Mail,
  MailCheck,
  Menu,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AppointmentType,
  ConfirmationNotification,
  LgpdPolicyConfig,
  PublicClinicResponse,
  PublicDoctor,
} from '../types.ts';
import { apiFetch, navigateTo, resolveAppPath, resolveAssetUrl } from '../lib/apiClient.ts';
import { applyClinicTheme } from '../lib/theme.ts';
import { useToast } from '../context/ToastContext.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface SlotItem {
  time: string;
  available: boolean;
}

interface BookingReceipt {
  protocolCode: string;
  patientProtocol?: string;
  doctorName: string;
  specialty: string;
  date: string;
  time: string;
  type: string;
  status: string;
  contact?: string;
  notification?: ConfirmationNotification;
}

interface CareRequestReceipt {
  protocolCode: string;
  patientProtocol?: string;
  specialty: string;
  preferredDate?: string;
  preferredPeriod: string;
  urgency: string;
  status: string;
  contact?: string;
  notification?: ConfirmationNotification;
}

interface LookupResult {
  kind?: 'appointment' | 'care_request';
  protocolCode: string;
  patientProtocol?: string;
  patientFirstName: string;
  doctorName: string;
  specialty: string;
  date: string;
  time: string;
  type: string;
  status: string;
}

const STATUS_LABELS: Record<string, string> = {
  pendente: 'Aguardando triagem',
  em_analise: 'Em análise',
  agendado: 'Agendado',
  confirmado: 'Confirmado',
  aguardando: 'Na recepção',
  em_atendimento: 'Em atendimento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
  falta: 'Não compareceu',
};

function formatDatePtBR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function buildWhatsAppHref(rawUrl: string, message?: string): string {
  const trimmed = rawUrl.trim();
  let base = '';
  if (/^https?:\/\//i.test(trimmed)) {
    base = trimmed;
  } else {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length >= 10) {
      const normalized = digits.length <= 11 ? `55${digits}` : digits;
      base = `https://wa.me/${normalized}`;
    }
  }
  if (!base) return '#';
  if (message && message.trim() && !base.includes('text=')) {
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

function buildInstagramHref(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const handle = trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
  if (handle) return `https://www.instagram.com/${handle}`;
  return '#';
}

export function PublicClinicView() {
  const toast = useToast();
  const currentYear = new Date().getFullYear();
  const [clinic, setClinic] = useState<PublicClinicResponse | null>(null);
  const [clinicLoading, setClinicLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Care Request, Booking & Lookup state
  const [bookingTab, setBookingTab] = useState<'request' | 'book' | 'lookup'>('request');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsCheckedAt, setSlotsCheckedAt] = useState('');
  const [selectedTime, setSelectedTime] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [insurance, setInsurance] = useState('Particular');
  const [appointmentType, setAppointmentType] = useState<AppointmentType>('Primeira Consulta');
  const [notes, setNotes] = useState('');

  // Care Request fields
  const [reqSpecialty, setReqSpecialty] = useState('Clínica Geral / Avaliação Inicial');
  const [reqPreferredDate, setReqPreferredDate] = useState('');
  const [reqPreferredPeriod, setReqPreferredPeriod] = useState<'Manhã' | 'Tarde' | 'Qualquer horário'>(
    'Qualquer horário',
  );
  const [reqUrgency, setReqUrgency] = useState<'Rotina' | 'Prioritário'>('Rotina');
  const [reqNotes, setReqNotes] = useState('');
  const [reqError, setReqError] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqReceipt, setReqReceipt] = useState<CareRequestReceipt | null>(null);

  const [bookingError, setBookingError] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null);
  const [copiedProtocol, setCopiedProtocol] = useState(false);

  // Lookup state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupContact, setLookupContact] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [cancelMessage, setCancelMessage] = useState('');

  // LGPD Consent & Policy state
  const [lgpdPolicy, setLgpdPolicy] = useState<LgpdPolicyConfig | null>(null);
  const [lgpdConsentAccepted, setLgpdConsentAccepted] = useState(false);
  const [lgpdCommunicationsConsent, setLgpdCommunicationsConsent] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadClinic() {
      try {
        const [res, policyRes] = await Promise.all([
          apiFetch('/api/public/clinic'),
          apiFetch('/api/public/lgpd-policy'),
        ]);
        if (res.ok) {
          const data = (await res.json()) as PublicClinicResponse;
          if (active) {
            setClinic(data);
            applyClinicTheme(data.siteConfig?.primaryColor, data.siteConfig?.secondaryColor);
            if (data.doctors.length > 0) {
              setSelectedDoctorId(data.doctors[0].id);
            }
          }
        }
        if (policyRes.ok) {
          const pData = (await policyRes.json()) as { policy?: LgpdPolicyConfig };
          if (active && pData.policy) {
            setLgpdPolicy(pData.policy);
          }
        }
      } finally {
        if (active) setClinicLoading(false);
      }
    }
    void loadClinic();
    return () => {
      active = false;
    };
  }, []);

  const fetchSlots = React.useCallback(
    async (silent = false) => {
      if (!selectedDoctorId || !selectedDate) return;
      if (!silent) {
        setSlotsLoading(true);
        setSelectedTime('');
      }
      try {
        const params = new URLSearchParams({
          doctorId: selectedDoctorId,
          date: selectedDate,
        });
        const res = await apiFetch(`/api/public/slots?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { slots: SlotItem[]; checkedAt?: string };
          setSlots(data.slots);
          if (data.checkedAt) {
            setSlotsCheckedAt(
              new Date(data.checkedAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            );
          }
          setSelectedTime((prev) => {
            if (!prev) return '';
            const stillFree = data.slots.find((s) => s.time === prev)?.available;
            return stillFree ? prev : '';
          });
        }
      } finally {
        if (!silent) setSlotsLoading(false);
      }
    },
    [selectedDoctorId, selectedDate],
  );

  useEffect(() => {
    if (!selectedDoctorId || !selectedDate) return;
    void fetchSlots(false);
    const interval = window.setInterval(() => {
      void fetchSlots(true);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [selectedDoctorId, selectedDate, fetchSlots]);

  const brandName =
    clinic?.siteConfig?.tradeName ||
    clinic?.siteConfig?.clinicName ||
    clinic?.clinicName ||
    'ClínicaPro';

  useEffect(() => {
    document.title = `${brandName} — Clínica Médica, Agendamentos e Prontuário Eletrônico`;
  }, [brandName]);

  function handleDownloadIcs(rec: BookingReceipt) {
    const startCompact = `${rec.date.replace(/-/g, '')}T${rec.time.replace(':', '')}00`;
    const [hh, mm] = rec.time.split(':').map(Number);
    const endMinutes = hh * 60 + mm + 30;
    const endH = String(Math.floor(endMinutes / 60)).padStart(2, '0');
    const endM = String(endMinutes % 60).padStart(2, '0');
    const endCompact = `${rec.date.replace(/-/g, '')}T${endH}${endM}00`;
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      `PRODID:-//${brandName}//Agendamento//PT-BR`,
      'BEGIN:VEVENT',
      `UID:${rec.protocolCode}@clinicapro`,
      `DTSTART:${startCompact}`,
      `DTEND:${endCompact}`,
      `SUMMARY:Consulta ${brandName} - ${rec.doctorName}`,
      `DESCRIPTION:Especialidade: ${rec.specialty} | Protocolo: ${rec.protocolCode}`,
      `LOCATION:${clinic?.siteConfig?.address || clinic?.address || 'Av. Brigadeiro Luís Antônio, 2840 - Jardins, São Paulo'}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `consulta-${rec.protocolCode}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleSelectDoctorFromCard(doctor: PublicDoctor) {
    setSelectedDoctorId(doctor.id);
    setBookingTab('book');
    setReceipt(null);
    const el = document.getElementById('agendar');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  async function handleBookingSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBookingError('');
    if (!selectedTime) {
      setBookingError('Selecione um horário disponível antes de confirmar.');
      return;
    }
    if (!lgpdConsentAccepted) {
      setBookingError(
        'É obrigatório autorizar o Termo de Consentimento LGPD para prosseguir com o agendamento.',
      );
      return;
    }

    setBookingSubmitting(true);
    try {
      const res = await apiFetch('/api/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          birthDate,
          insurance,
          doctorId: selectedDoctorId,
          date: selectedDate,
          time: selectedTime,
          type: appointmentType,
          notes,
          lgpdConsentAccepted,
          lgpdCommunicationsConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || 'Não foi possível agendar sua consulta.');
        toast.error('Não foi possível agendar', data.error);
        return;
      }
      const confirmedReceipt: BookingReceipt = {
        ...(data as BookingReceipt),
        contact: email || phone,
      };
      setReceipt(confirmedReceipt);
      setSlots((prev) =>
        prev.map((s) => (s.time === selectedTime ? { ...s, available: false } : s)),
      );
      setSelectedTime('');
      setNotes('');
      toast.success(
        'Agendamento confirmado!',
        `Protocolo ${confirmedReceipt.protocolCode} · ${formatDatePtBR(confirmedReceipt.date)} às ${confirmedReceipt.time}`,
      );
    } catch {
      setBookingError('Falha de comunicação. Tente novamente em instantes.');
      toast.error('Falha de comunicação ao agendar');
    } finally {
      setBookingSubmitting(false);
    }
  }

  async function handleCareRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReqError('');
    if (!lgpdConsentAccepted) {
      setReqError(
        'É obrigatório autorizar o Termo de Consentimento LGPD para enviar sua solicitação de atendimento.',
      );
      return;
    }
    setReqSubmitting(true);
    try {
      const res = await apiFetch('/api/public/care-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          birthDate,
          insurance,
          specialty: reqSpecialty,
          preferredDate: reqPreferredDate || undefined,
          preferredPeriod: reqPreferredPeriod,
          urgency: reqUrgency,
          notes: reqNotes,
          lgpdConsentAccepted,
          lgpdCommunicationsConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReqError(data.error || 'Não foi possível enviar sua solicitação.');
        toast.error('Erro ao enviar solicitação', data.error);
        return;
      }
      const createdReq: CareRequestReceipt = {
        ...(data as CareRequestReceipt),
        contact: email || phone,
      };
      setReqReceipt(createdReq);
      setReqNotes('');
      toast.success('Solicitação enviada!', `Protocolo ${createdReq.protocolCode}`);
    } catch {
      setReqError('Falha de comunicação. Tente novamente em instantes.');
      toast.error('Falha de comunicação ao enviar solicitação');
    } finally {
      setReqSubmitting(false);
    }
  }

  async function handleLookupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLookupError('');
    setCancelMessage('');
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const res = await apiFetch('/api/public/appointments/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ protocolCode: lookupCode, contact: lookupContact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'Agendamento não encontrado.');
        return;
      }
      setLookupResult(data as LookupResult);
    } catch {
      setLookupError('Erro ao consultar protocolo.');
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleCancelPublicAppointment() {
    if (!lookupResult) return;
    setLookupError('');
    setCancelMessage('');
    const res = await apiFetch('/api/public/appointments/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protocolCode: lookupCode, contact: lookupContact }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLookupError(data.error || 'Não foi possível cancelar.');
      toast.error('Erro ao cancelar consulta', data.error);
      return;
    }
    setLookupResult((prev) => (prev ? { ...prev, status: 'cancelado' } : null));
    setCancelMessage('Consulta cancelada com sucesso.');
    toast.info('Consulta cancelada com sucesso');
  }

  const minDate = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones (wordmark, 4 links, 1 CTA) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-8">
          <a
            href="#inicio"
            className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {clinic?.siteConfig?.logoUrl && (
              <img
                src={resolveAssetUrl(clinic.siteConfig.logoUrl)}
                alt={brandName}
                className="h-8 w-auto max-w-[120px] object-contain"
              />
            )}
            <span>{brandName}</span>
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600"
          >
            <a
              href="#especialidades"
              className="hover:text-[#0EA5E9] transition-colors whitespace-nowrap shrink-0"
            >
              Especialidades
            </a>
            <a
              href="#corpo-clinico"
              className="hover:text-[#0EA5E9] transition-colors whitespace-nowrap shrink-0"
            >
              Corpo Clínico
            </a>
            <a
              href="#agendar"
              onClick={() => setBookingTab('book')}
              className="hover:text-[#0EA5E9] transition-colors whitespace-nowrap shrink-0"
            >
              Agendar
            </a>
            <a
              href="#agendar"
              onClick={() => setBookingTab('lookup')}
              className="hover:text-[#0EA5E9] transition-colors whitespace-nowrap shrink-0"
            >
              Minha Consulta
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="#agendar"
              onClick={() => setBookingTab('request')}
              className="hidden md:inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Solicitar Atendimento
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-100 bg-white px-4 py-4 space-y-2">
            <a
              href="#especialidades"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 text-sm font-medium text-slate-700"
            >
              Especialidades
            </a>
            <a
              href="#corpo-clinico"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 text-sm font-medium text-slate-700"
            >
              Corpo Clínico
            </a>
            <a
              href="#agendar"
              onClick={() => {
                setBookingTab('request');
                setMobileMenuOpen(false);
              }}
              className="block py-2.5 text-sm font-medium text-slate-700"
            >
              Solicitar Atendimento
            </a>
            <a
              href="#agendar"
              onClick={() => {
                setBookingTab('lookup');
                setMobileMenuOpen(false);
              }}
              className="block py-2.5 text-sm font-medium text-slate-700"
            >
              Minha Consulta
            </a>
            <a
              href="#agendar"
              onClick={() => {
                setBookingTab('request');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-center mt-2 px-4 py-3 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
            >
              Solicitar Atendimento Online
            </a>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section id="inicio" className="bg-white border-b border-slate-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-semibold text-[#0EA5E9] mb-4">
                  {clinic?.siteConfig?.heroKicker ||
                    'São Paulo · Jardins · Atendimento Presencial e Preventivo'}
                </p>
                <h1
                  className="font-semibold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]"
                  style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.4rem)' }}
                >
                  {clinic?.siteConfig?.heroTitle ||
                    'Cuidado médico de precisão, do agendamento ao prontuário.'}
                </h1>
                <p className="mt-6 text-base text-slate-600 leading-relaxed max-w-xl">
                  {clinic?.siteConfig?.heroDescription ||
                    `A ${brandName} integra atendimento humanizado por especialistas, agendamento online com confirmação imediata e histórico clínico eletrônico protegido por controle rigoroso de acesso.`}
                </p>
                <div className="mt-9 flex flex-wrap items-center gap-4">
                  <a
                    href="#agendar"
                    onClick={() => setBookingTab('request')}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Calendar className="w-4 h-4" aria-hidden="true" />
                    Solicitar Atendimento
                  </a>
                  <a
                    href="#agendar"
                    onClick={() => setBookingTab('lookup')}
                    className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-medium text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Consultar Protocolo
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-64 sm:h-80 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-50">
                  <ResilientImage
                    src="/src/assets/images/hero_clinic_interior_1795791947223.jpg"
                    alt={`Recepção arquitetônica iluminada da clínica ${brandName}`}
                    className="w-full h-full object-cover"
                    fallbackLabel={`${brandName} · Recepção Principal`}
                  />
                </div>
              </div>
            </div>

            {/* Full-width 4-column structural proof strip */}
            <div className="mt-16 pt-10 border-t border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-8">
              {(
                clinic?.siteConfig?.metrics || [
                  { value: '18.400+', label: 'Consultas e acompanhamentos realizados desde 2019' },
                  { value: '30 min', label: 'Duração média dedicada por consulta clínica' },
                  { value: '100%', label: 'Prontuário eletrônico com sigilo médico e auditoria' },
                  { value: '07h30–20h', label: 'Atendimento estendido de segunda a sábado' },
                ]
              ).map((metric, idx) => (
                <div key={idx}>
                  <p className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 tabular-nums">
                    {metric.value}
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">{metric.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Specialties & Clinic Architecture Bento */}
        <section id="especialidades" className="py-20 lg:py-28 bg-slate-50/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                {clinic?.siteConfig?.specialtiesHeading ||
                  'Especialidades integradas em um único histórico clínico'}
              </h2>
              <p className="mt-4 text-base text-slate-600 leading-relaxed">
                {clinic?.siteConfig?.specialtiesSubheading ||
                  'Cada consulta alimenta de forma segura a linha do tempo do paciente, permitindo que o corpo clínico acompanhe sinais vitais, alergias e prescrições sem perda de contexto.'}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl overflow-hidden flex flex-col">
                <div className="aspect-[16/9] sm:aspect-[4/3] lg:aspect-[16/10] bg-slate-50 overflow-hidden">
                <ResilientImage
                  src="/src/assets/images/clinic_consultation_room_1795791947767.jpg"
                  alt={`Consultório médico equipado da ${brandName}`}
                  className="w-full h-full object-cover"
                  fallbackLabel={`Consultório ${brandName}`}
                />
              </div>
              <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-xs text-slate-500 mb-2">
                    {clinic?.siteConfig?.facilityKicker ||
                      'Infraestrutura Clínica · Padrão CFM & LGPD'}
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900">
                    {clinic?.siteConfig?.facilityTitle ||
                      'Consultórios preparados para diagnóstico completo na primeira visita'}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {clinic?.siteConfig?.facilityDescription ||
                      'Eletrocardiograma de repouso, dermatoscopia digital e aferição multiparamétrica integrados diretamente ao prontuário eletrônico durante a consulta.'}
                  </p>
                </div>
              </div>
            </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 flex flex-col justify-between divide-y divide-slate-100">
                {(
                  clinic?.siteConfig?.specialtiesList || [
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
                      title: '03. Clínica Médica & Pediatria',
                      description:
                        'Acompanhamento longitudinal da saúde familiar, do lactente ao adulto.',
                    },
                    {
                      title: '04. Gestão Segura de Prontuários',
                      description:
                        'Recepção acessa apenas agenda e cadastro; dados clínicos ficam restritos aos médicos.',
                    },
                  ]
                ).map((spec, idx, arr) => (
                  <div
                    key={idx}
                    className={
                      idx === 0 ? 'pb-6' : idx === arr.length - 1 ? 'pt-6' : 'py-6'
                    }
                  >
                    <h3 className="text-base font-semibold text-slate-900">{spec.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{spec.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Doctors Directory */}
        <section id="corpo-clinico" className="py-20 lg:py-28 bg-white border-y border-slate-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                {clinic?.siteConfig?.doctorsHeading || 'Corpo Clínico'}
              </h2>
              <p className="mt-4 text-base text-slate-600 leading-relaxed">
                {clinic?.siteConfig?.doctorsSubheading ||
                  'Escolha o especialista de sua preferência para visualizar os horários disponíveis em tempo real.'}
              </p>
            </div>

            {clinicLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="border border-slate-200/80 rounded-2xl p-6 space-y-4 animate-pulse"
                  >
                    <div className="aspect-square bg-slate-100 rounded-xl" />
                    <div className="h-5 bg-slate-100 rounded w-2/3" />
                    <div className="h-4 bg-slate-100 rounded w-full" />
                  </div>
                ))}
              </div>
            ) : (clinic?.doctors || []).length === 0 ? (
              <div className="border border-slate-200/80 rounded-2xl p-10 text-center bg-slate-50/70">
                <p className="text-sm font-medium text-slate-900">
                  Corpo clínico em atualização
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  Nenhum profissional cadastrado para exibição pública no momento.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {(clinic?.doctors || []).map((doc) => (
                  <article
                    key={doc.id}
                    className="border border-slate-200/80 rounded-2xl overflow-hidden bg-white flex flex-col"
                  >
                    <div className="aspect-square bg-slate-50 overflow-hidden">
                      <ResilientImage
                        src={doc.avatarUrl}
                        alt={`Foto de ${doc.name}`}
                        className="w-full h-full object-cover object-top"
                        fallbackLabel={doc.name}
                      />
                    </div>
                    <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-xs text-[#0284C7] font-medium">
                          {doc.specialty} · {doc.crm}
                        </p>
                        <h3 className="mt-2 text-lg font-semibold text-slate-900">{doc.name}</h3>
                        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{doc.bio}</p>
                      </div>
                      <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between gap-4">
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          {doc.consultationDurationMin} min
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectDoctorFromCard(doc)}
                          className="px-4 py-2 text-xs font-semibold text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Agendar consulta
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Booking, Care Request & Protocol Check */}
        <section id="agendar" className="py-20 lg:py-28 bg-slate-50/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                  Solicitação de Atendimento & Agendamento
                </h2>
                <p className="mt-3 text-base text-slate-600">
                  Envie sua solicitação de atendimento, escolha um horário na agenda ou consulte seu protocolo.
                </p>
              </div>

              <div className="inline-flex flex-wrap p-1 bg-slate-200/70 rounded-xl self-start md:self-auto gap-1">
                <button
                  type="button"
                  onClick={() => setBookingTab('request')}
                  className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    bookingTab === 'request'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Solicitar Atendimento
                </button>
                <button
                  type="button"
                  onClick={() => setBookingTab('book')}
                  className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    bookingTab === 'book'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Agendar Horário
                </button>
                <button
                  type="button"
                  onClick={() => setBookingTab('lookup')}
                  className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    bookingTab === 'lookup'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Consultar Protocolo
                </button>
              </div>
            </div>

            {bookingTab === 'request' ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-10">
                {reqReceipt ? (
                  <div className="max-w-xl mx-auto py-6 text-center space-y-6">
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 mx-auto">
                      <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                    </div>
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">
                      Solicitação Registrada na Central da Clínica
                    </p>
                    <h3 className="mt-1 text-2xl font-bold text-slate-900">
                      Protocolo{' '}
                      <span className="font-mono tabular-nums">{reqReceipt.protocolCode}</span>
                    </h3>
                    {reqReceipt.patientProtocol && (
                      <p className="mt-1 text-xs font-mono text-slate-600 tabular-nums">
                        Protocolo individual do paciente: {reqReceipt.patientProtocol}
                      </p>
                    )}
                    <p className="mt-2 text-sm text-slate-600">
                      Sua solicitação foi recebida pela recepção e equipe clínica para confirmação do atendimento.
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-left grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Área / Especialidade</p>
                      <p className="font-medium text-slate-900">{reqReceipt.specialty}</p>
                      <p className="text-xs text-slate-600">Prioridade: {reqReceipt.urgency}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Preferência</p>
                      <p className="font-mono font-medium text-slate-900 tabular-nums">
                        {reqReceipt.preferredDate
                          ? `${formatDatePtBR(reqReceipt.preferredDate)} · `
                          : ''}
                        {reqReceipt.preferredPeriod}
                      </p>
                      <p className="text-xs text-slate-600">Status: Aguardando triagem</p>
                    </div>
                  </div>

                  {reqReceipt.notification && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-left space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                        <MailCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>
                          Comprovante registrado na central da clínica ({reqReceipt.notification.channel})
                        </span>
                      </div>
                      <p className="text-xs text-emerald-900/90 leading-relaxed">
                        {reqReceipt.notification.message}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(reqReceipt.protocolCode);
                        setCopiedProtocol(true);
                        toast.info('Protocolo copiado', reqReceipt.protocolCode);
                        window.setTimeout(() => setCopiedProtocol(false), 2000);
                      }}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      {copiedProtocol ? 'Protocolo copiado' : 'Copiar protocolo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLookupCode(reqReceipt.protocolCode);
                        setLookupContact(reqReceipt.contact || email || phone);
                        setBookingTab('lookup');
                      }}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      Acompanhar protocolo
                    </button>
                    <button
                      type="button"
                      onClick={() => setReqReceipt(null)}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                    >
                      Nova solicitação
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCareRequestSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
                  <div className="lg:col-span-6 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">
                      01. Detalhes do atendimento solicitado
                    </h3>

                    <div>
                      <label
                        htmlFor="req-specialty"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Especialidade ou área desejada *
                      </label>
                      <select
                        id="req-specialty"
                        value={reqSpecialty}
                        onChange={(e) => setReqSpecialty(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                      >
                        <option value="Clínica Geral / Avaliação Inicial">
                          Clínica Geral / Avaliação Inicial
                        </option>
                        {(clinic?.siteConfig?.specialtiesList || []).map((s, idx) => (
                          <option key={idx} value={s.title.replace(/^\d+\.\s*/, '')}>
                            {s.title.replace(/^\d+\.\s*/, '')}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="req-date"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Data preferida
                        </label>
                        <input
                          id="req-date"
                          type="date"
                          min={minDate}
                          value={reqPreferredDate}
                          onChange={(e) => setReqPreferredDate(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="req-period"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Período
                        </label>
                        <select
                          id="req-period"
                          value={reqPreferredPeriod}
                          onChange={(e) =>
                            setReqPreferredPeriod(
                              e.target.value as 'Manhã' | 'Tarde' | 'Qualquer horário',
                            )
                          }
                          className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        >
                          <option value="Qualquer horário">Qualquer horário</option>
                          <option value="Manhã">Manhã</option>
                          <option value="Tarde">Tarde</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="req-urgency"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Prioridade
                        </label>
                        <select
                          id="req-urgency"
                          value={reqUrgency}
                          onChange={(e) =>
                            setReqUrgency(e.target.value as 'Rotina' | 'Prioritário')
                          }
                          className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        >
                          <option value="Rotina">Rotina</option>
                          <option value="Prioritário">Prioritário</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="req-notes"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Motivo do atendimento / principais sintomas *
                      </label>
                      <textarea
                        id="req-notes"
                        rows={4}
                        required
                        minLength={5}
                        value={reqNotes}
                        onChange={(e) => setReqNotes(e.target.value)}
                        placeholder="Descreva sua queixa, necessidade de avaliação, retorno ou exames a analisar..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-6 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">
                      02. Seus dados para retorno e confirmação
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="req-name"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Nome completo *
                        </label>
                        <input
                          id="req-name"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Seu nome completo"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="req-phone"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Telefone / WhatsApp *
                        </label>
                        <input
                          id="req-phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="(11) 99999-9999"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="req-email"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          E-mail *
                        </label>
                        <input
                          id="req-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="voce@email.com"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="req-birth"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Data de nascimento *
                        </label>
                        <input
                          id="req-birth"
                          type="date"
                          required
                          value={birthDate}
                          onChange={(e) => setBirthDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="req-insurance"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Convênio / Modalidade
                        </label>
                        <select
                          id="req-insurance"
                          value={insurance}
                          onChange={(e) => setInsurance(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        >
                          <option value="Particular">Particular</option>
                          <option value="Bradesco Saúde">Bradesco Saúde</option>
                          <option value="SulAmérica">SulAmérica</option>
                          <option value="Amil">Amil</option>
                          <option value="Unimed">Unimed</option>
                        </select>
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <ShieldCheck className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                          Consentimento LGPD & Sigilo de Saúde
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {lgpdPolicy?.termVersion || 'v2026.1'}
                        </span>
                      </div>
                      <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={lgpdConsentAccepted}
                          onChange={(e) => setLgpdConsentAccepted(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                        />
                        <span>
                          Autorizo a coleta dos meus dados cadastrais e o tratamento de dados
                          pessoais sensíveis de saúde por <strong>{brandName}</strong> para triagem,
                          atendimento e prontuário eletrônico (Lei nº 13.709/2018 — LGPD). *
                        </span>
                      </label>
                      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lgpdCommunicationsConsent}
                          onChange={(e) => setLgpdCommunicationsConsent(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                        />
                        <span>
                          Aceito receber confirmações e lembretes de consulta via WhatsApp e e-mail.
                        </span>
                      </label>
                      {lgpdPolicy && (
                        <p className="text-[11px] text-slate-500">
                          Encarregado (DPO): {lgpdPolicy.dpoName} · {lgpdPolicy.dpoEmail}
                        </p>
                      )}
                    </div>

                    {reqError && (
                      <div
                        role="alert"
                        className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
                      >
                        {reqError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={reqSubmitting}
                      className="w-full py-3.5 px-6 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-60 rounded-lg transition-colors"
                    >
                      {reqSubmitting
                        ? 'Enviando solicitação...'
                        : 'Enviar Solicitação de Atendimento'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : bookingTab === 'book' ? (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-10">
              {receipt ? (
                <div className="max-w-xl mx-auto py-6 text-center space-y-6">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 mx-auto">
                    <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">
                      Agendamento Registrado na Agenda Médica
                    </p>
                    <h3 className="mt-1 text-2xl font-bold text-slate-900">
                      Protocolo{' '}
                      <span className="font-mono tabular-nums">{receipt.protocolCode}</span>
                    </h3>
                    {receipt.patientProtocol && (
                      <p className="mt-1 text-xs font-mono text-slate-600 tabular-nums">
                        Protocolo individual do paciente: {receipt.patientProtocol}
                      </p>
                    )}
                    <p className="mt-2 text-sm text-slate-600">
                      Seu horário foi reservado automaticamente no painel da recepção e do médico.
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 text-left grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Especialista</p>
                      <p className="font-medium text-slate-900">{receipt.doctorName}</p>
                      <p className="text-xs text-slate-600">{receipt.specialty}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Data e Horário</p>
                      <p className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatDatePtBR(receipt.date)} às {receipt.time}
                      </p>
                      <p className="text-xs text-slate-600">{receipt.type}</p>
                    </div>
                  </div>

                  {receipt.notification && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-left space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                        <MailCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>
                          Comprovante registrado na agenda ({receipt.notification.channel})
                        </span>
                      </div>
                      <p className="text-xs text-emerald-900/90 leading-relaxed">
                        {receipt.notification.message}
                      </p>
                      <p className="text-[11px] font-mono text-emerald-800">
                        Titular: {receipt.notification.recipientEmail} ·{' '}
                        {receipt.notification.recipientPhone}
                      </p>
                      {clinic?.siteConfig?.floatingButtons?.whatsapp?.enabled &&
                        buildWhatsAppHref(clinic.siteConfig.floatingButtons.whatsapp.url) !== '#' && (
                          <div className="pt-1">
                            <a
                              href={buildWhatsAppHref(
                                clinic.siteConfig.floatingButtons.whatsapp.url,
                                `Olá! Realizei o agendamento pelo site (${receipt.protocolCode}) com ${receipt.doctorName} em ${formatDatePtBR(receipt.date)} às ${receipt.time}.`,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                            >
                              Enviar protocolo no WhatsApp da clínica
                            </a>
                          </div>
                        )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadIcs(receipt)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                      Adicionar ao Calendário
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(receipt.protocolCode);
                        setCopiedProtocol(true);
                        toast.info('Protocolo copiado', receipt.protocolCode);
                        window.setTimeout(() => setCopiedProtocol(false), 2000);
                      }}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      {copiedProtocol ? 'Protocolo copiado' : 'Copiar protocolo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLookupCode(receipt.protocolCode);
                        setLookupContact(receipt.contact || email || phone);
                        setBookingTab('lookup');
                      }}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      Consultar protocolo
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceipt(null)}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                    >
                      Novo agendamento
                    </button>
                  </div>
                </div>
              ) : (clinic?.doctors || []).length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <Calendar className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-medium text-slate-900">
                    Agenda por horário direto em atualização
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Você pode enviar uma Solicitação de Atendimento agora mesmo para que nossa equipe retorne com a confirmação.
                  </p>
                  <button
                    type="button"
                    onClick={() => setBookingTab('request')}
                    className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                  >
                    Ir para Solicitação de Atendimento
                  </button>
                </div>
              ) : (
                <form onSubmit={handleBookingSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
                  {/* Step 1: Doctor, Date & Slot */}
                  <div className="lg:col-span-6 space-y-5">
                    <h3 className="text-base font-semibold text-slate-900">
                      01. Escolha o especialista e o horário
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="book-doctor"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Médico / Especialidade
                        </label>
                        <select
                          id="book-doctor"
                          value={selectedDoctorId}
                          onChange={(e) => setSelectedDoctorId(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        >
                          {(clinic?.doctors || []).map((doc) => (
                            <option key={doc.id} value={doc.id}>
                              {doc.name} — {doc.specialty}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="book-date"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Data desejada
                        </label>
                        <input
                          id="book-date"
                          type="date"
                          min={minDate}
                          required
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <p className="text-xs font-medium text-slate-700">
                          Horários disponíveis em{' '}
                          <span className="font-mono tabular-nums">
                            {formatDatePtBR(selectedDate)}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => void fetchSlots(false)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 hover:text-[#0284C7] transition-colors"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          {slotsCheckedAt ? `Agenda ao vivo · ${slotsCheckedAt}` : 'Atualizar agenda'}
                        </button>
                      </div>
                      {slotsLoading ? (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                          {Array.from({ length: 8 }).map((_, i) => (
                            <div
                              key={i}
                              className="h-11 bg-slate-100 rounded-lg animate-pulse"
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-4 gap-2">
                          {slots.map((slot) => {
                            const active = selectedTime === slot.time;
                            return (
                              <button
                                key={slot.time}
                                type="button"
                                disabled={!slot.available}
                                onClick={() => setSelectedTime(slot.time)}
                                className={`min-h-[44px] px-2 py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                                  !slot.available
                                    ? 'bg-slate-100 border-slate-200 text-slate-400 line-through cursor-not-allowed'
                                    : active
                                      ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white font-semibold'
                                      : 'bg-white border-slate-200 text-slate-800 hover:border-[#0EA5E9] hover:text-[#0284C7]'
                                }`}
                              >
                                {slot.time}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Step 2: Patient Info */}
                  <div className="lg:col-span-6 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">
                      02. Seus dados para confirmação
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="book-name"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Nome completo
                        </label>
                        <input
                          id="book-name"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Seu nome completo"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="book-phone"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Telefone / WhatsApp
                        </label>
                        <input
                          id="book-phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="(11) 99999-9999"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="book-email"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          E-mail
                        </label>
                        <input
                          id="book-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="voce@email.com"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="book-birth"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Data de nascimento
                        </label>
                        <input
                          id="book-birth"
                          type="date"
                          required
                          value={birthDate}
                          onChange={(e) => setBirthDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="book-insurance"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Convênio / Modalidade
                        </label>
                        <select
                          id="book-insurance"
                          value={insurance}
                          onChange={(e) => setInsurance(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        >
                          <option value="Particular">Particular</option>
                          <option value="Bradesco Saúde">Bradesco Saúde</option>
                          <option value="SulAmérica">SulAmérica</option>
                          <option value="Amil">Amil</option>
                          <option value="Unimed">Unimed</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="book-type"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Tipo de atendimento
                        </label>
                        <select
                          id="book-type"
                          value={appointmentType}
                          onChange={(e) => setAppointmentType(e.target.value as AppointmentType)}
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        >
                          <option value="Primeira Consulta">Primeira Consulta</option>
                          <option value="Retorno">Retorno</option>
                          <option value="Exame">Avaliação de Exames</option>
                          <option value="Urgência">Atendimento Prioritário</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="book-notes"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Motivo breve da consulta (opcional)
                        </label>
                        <textarea
                          id="book-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Ex: Check-up anual, revisão de medicação..."
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                        />
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <ShieldCheck className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                          Consentimento LGPD & Sigilo de Saúde
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {lgpdPolicy?.termVersion || 'v2026.1'}
                        </span>
                      </div>
                      <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={lgpdConsentAccepted}
                          onChange={(e) => setLgpdConsentAccepted(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                        />
                        <span>
                          Autorizo a coleta dos meus dados cadastrais e o tratamento de dados
                          pessoais sensíveis de saúde por <strong>{brandName}</strong> para
                          agendamento e prontuário eletrônico (LGPD). *
                        </span>
                      </label>
                      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lgpdCommunicationsConsent}
                          onChange={(e) => setLgpdCommunicationsConsent(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                        />
                        <span>
                          Aceito receber confirmações e lembretes de consulta via WhatsApp e e-mail.
                        </span>
                      </label>
                      {lgpdPolicy && (
                        <p className="text-[11px] text-slate-500">
                          Encarregado (DPO): {lgpdPolicy.dpoName} · {lgpdPolicy.dpoEmail}
                        </p>
                      )}
                    </div>

                    {bookingError && (
                      <div
                        role="alert"
                        className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
                      >
                        {bookingError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={bookingSubmitting}
                      className="w-full py-3.5 px-6 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-60 rounded-lg transition-colors"
                    >
                      {bookingSubmitting ? 'Confirmando horário...' : 'Confirmar Agendamento'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-10 max-w-2xl">
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                Consultar ou cancelar agendamento
              </h3>
              <p className="text-sm text-slate-600 mb-6">
                Por segurança, informe seu código de protocolo e o e-mail ou telefone cadastrado.
              </p>

              <form onSubmit={handleLookupSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="lookup-code"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Protocolo
                  </label>
                  <input
                    id="lookup-code"
                    type="text"
                    required
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value)}
                    placeholder="CP-2026-4812"
                    className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lookup-contact"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    E-mail ou telefone
                  </label>
                  <input
                    id="lookup-contact"
                    type="text"
                    required
                    value={lookupContact}
                    onChange={(e) => setLookupContact(e.target.value)}
                    placeholder="voce@email.com ou (11) 9..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                  >
                    <Search className="w-4 h-4" aria-hidden="true" />
                    {lookupLoading ? 'Consultando...' : 'Buscar Consulta'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('/portal')}
                    className="text-xs font-medium text-[#0284C7] hover:text-[#0369A1] underline underline-offset-4"
                  >
                    Acessar Portal Completo do Paciente (Documentos, Exames e Pagamentos)
                  </button>
                </div>
              </form>

              {lookupError && (
                <div
                  role="alert"
                  className="mt-4 p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
                >
                  {lookupError}
                </div>
              )}

              {cancelMessage && (
                <div className="mt-4 p-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
                  {cancelMessage}
                </div>
              )}

              {lookupResult && (
                <div className="mt-6 pt-6 border-t border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 font-mono">
                        {lookupResult.protocolCode}
                        {lookupResult.patientProtocol
                          ? ` · Paciente ${lookupResult.patientProtocol}`
                          : ''}
                      </p>
                      <p className="text-lg font-semibold text-slate-900">
                        {lookupResult.doctorName}
                      </p>
                      <p className="text-sm text-slate-600">{lookupResult.specialty}</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-mono font-medium text-slate-900 tabular-nums">
                        {formatDatePtBR(lookupResult.date)} · {lookupResult.time}
                      </p>
                      <p className="text-xs font-medium text-emerald-700 mt-1">
                        Status: {STATUS_LABELS[lookupResult.status] || lookupResult.status}
                      </p>
                    </div>
                  </div>

                  {(lookupResult.status === 'agendado' ||
                    lookupResult.status === 'confirmado' ||
                    lookupResult.status === 'pendente' ||
                    lookupResult.status === 'em_analise') && (
                    <button
                      type="button"
                      onClick={handleCancelPublicAppointment}
                      className="px-4 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      {lookupResult.kind === 'care_request'
                        ? 'Cancelar esta solicitação'
                        : 'Cancelar este agendamento'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-100 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <p className="text-base font-semibold text-slate-900">{brandName}</p>
              <p className="text-xs text-slate-500">
                {clinic?.address || 'Av. Brigadeiro Luís Antônio, 2840 — Jardins, São Paulo · SP'}
              </p>
              {(clinic?.siteConfig?.legalName ||
                clinic?.siteConfig?.cnpj ||
                clinic?.siteConfig?.technicalDirector) && (
                <p className="text-[11px] text-slate-400">
                  {[
                    clinic?.siteConfig?.legalName,
                    clinic?.siteConfig?.cnpj ? `CNPJ ${clinic.siteConfig.cnpj}` : '',
                    clinic?.siteConfig?.technicalDirector
                      ? `Resp. Técnico: ${clinic.siteConfig.technicalDirector}${
                          clinic?.siteConfig?.technicalDirectorRegister
                            ? ` (${clinic.siteConfig.technicalDirectorRegister})`
                            : ''
                        }`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                {clinic?.phone || '(11) 3090-4420'}
              </span>
              {clinic?.siteConfig?.email && (
                <a
                  href={`mailto:${clinic.siteConfig.email}`}
                  className="inline-flex items-center gap-1.5 hover:text-slate-800 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  {clinic.siteConfig.email}
                </a>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {clinic?.hours || 'Segunda a Sábado · 07h30 às 20h00'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {clinic?.siteConfig?.footerPrivacyNote || 'Dados clínicos sob sigilo médico e LGPD'}
              </span>
              <a
                href={resolveAppPath('/portal')}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('/portal');
                }}
                className="inline-flex items-center gap-1 font-medium text-[#0284C7] hover:underline"
              >
                Portal do Paciente
              </a>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>
              © {currentYear} {brandName}. Todos os direitos reservados.
            </p>
            <p>
              Sistema desenvolvido por{' '}
              <span className="font-semibold text-slate-700 tracking-tight">
                Synapse Automação
              </span>
            </p>
          </div>
        </div>
      </footer>

      {/* Floating Editable Action Dock (WhatsApp & Instagram) */}
      {(() => {
        const fb = clinic?.siteConfig?.floatingButtons;
        if (!fb) return null;
        const showWhatsapp =
          fb.whatsapp?.enabled && buildWhatsAppHref(fb.whatsapp.url, fb.whatsapp.message) !== '#';
        const showInstagram =
          fb.instagram?.enabled && buildInstagramHref(fb.instagram.url) !== '#';
        if (!showWhatsapp && !showInstagram) return null;

        const isLeft = fb.position === 'left';
        return (
          <aside
            aria-label="Canais rápidos de atendimento"
            className={`fixed bottom-4 sm:bottom-6 ${
              isLeft ? 'left-4 sm:left-6 items-start' : 'right-4 sm:right-6 items-end'
            } z-40 flex flex-col gap-2.5`}
          >

            {showInstagram && (
              <a
                href={buildInstagramHref(fb.instagram.url)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={fb.instagram.label || 'Instagram'}
                title={fb.instagram.label || 'Instagram'}
                className={`group flex items-center gap-2.5 ${isLeft ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <span className="hidden sm:inline-block px-3 py-1.5 text-xs font-medium text-white bg-slate-900/90 rounded-lg shadow-md opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
                  {fb.instagram.label || 'Instagram'}
                </span>
                <span className="w-12 h-12 rounded-full bg-gradient-to-tr from-amber-500 via-rose-500 to-fuchsia-600 hover:opacity-95 text-white shadow-lg flex items-center justify-center transition-transform group-hover:scale-105">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-5 h-5"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                </span>
              </a>
            )}

            {showWhatsapp && (
              <a
                href={buildWhatsAppHref(fb.whatsapp.url, fb.whatsapp.message)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={fb.whatsapp.label || 'WhatsApp'}
                title={fb.whatsapp.label || 'WhatsApp'}
                className={`group flex items-center gap-2.5 ${isLeft ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <span className="hidden sm:inline-block px-3 py-1.5 text-xs font-medium text-white bg-slate-900/90 rounded-lg shadow-md opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
                  {fb.whatsapp.label || 'WhatsApp'}
                </span>
                <span className="w-12 h-12 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center justify-center transition-transform group-hover:scale-105">
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="w-5 h-5"
                    aria-hidden="true"
                  >
                    <path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.97.57 3.81 1.56 5.36L2 22l4.8-1.5A10.02 10.02 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2Zm5.83 14.17c-.24.69-1.42 1.32-1.97 1.4-.5.07-1.15.1-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.6-1.21-3.06 0-1.45.76-2.17 1.03-2.46.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.6.84 2.06.92 2.21.07.15.12.33.02.53-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.25 1.63 2.02 1.12 1 2.07 1.31 2.37 1.46.3.15.47.12.64-.08.18-.2.74-.86.94-1.15.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.08.13.08.73-.16 1.42Z" />
                  </svg>
                </span>
              </a>
            )}
          </aside>
        );
      })()}
    </div>
  );
}
