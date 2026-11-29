import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  ExternalLink,
  FileText,
  Lock,
  LogOut,
  Printer,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type {
  Appointment,
  CareRequest,
  ClinicalDocument,
  FinancialTransaction,
  LgpdConsentRecord,
  LgpdConsentScope,
  LgpdPolicyConfig,
} from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';
import { applyClinicTheme } from '../lib/theme.ts';
import { useToast } from '../context/ToastContext.tsx';

interface PatientPortalViewProps {
  onBackToPublic: () => void;
}

interface PortalData {
  clinic: {
    clinicName: string;
    tradeName?: string;
    phone: string;
    address: string;
    documentFooterText?: string;
  };
  patient: {
    id: string;
    protocolCode: string;
    fullName: string;
    email: string;
    phone: string;
    whatsapp: string;
    address: string;
    birthDate: string;
    insurance: string;
    consentAcceptedAt?: string;
    lgpdConsentStatus?: 'pendente' | 'ativo' | 'revogado';
    lgpdTermVersion?: string;
    lgpdSensitiveHealthConsent?: boolean;
    lgpdCommunicationsConsent?: boolean;
  };
  lgpdPolicy?: LgpdPolicyConfig;
  lgpdConsents?: LgpdConsentRecord[];
  appointments: Appointment[];
  careRequests: CareRequest[];
  documents: ClinicalDocument[];
  examAnalyses: Array<{
    id: string;
    examType: string;
    fileName: string;
    extractedSummary: string;
    createdAt: string;
  }>;
  payments: FinancialTransaction[];
}

export function PatientPortalView({ onBackToPublic }: PatientPortalViewProps) {
  const toast = useToast();
  const [token, setToken] = useState<string | null>(null);
  const [protocolCode, setProtocolCode] = useState('');
  const [contact, setContact] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loading, setLoading] = useState(false);

  const [portalData, setPortalData] = useState<PortalData | null>(null);
  const [activeTab, setActiveTab] = useState<
    'consultas' | 'documentos' | 'exames' | 'pagamentos' | 'dados' | 'lgpd'
  >('consultas');
  const [printableDoc, setPrintableDoc] = useState<ClinicalDocument | null>(null);

  // Update personal contact
  const [editPhone, setEditPhone] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [saveProfileMsg, setSaveProfileMsg] = useState('');

  // Reschedule request
  const [reschedSpecialty, setReschedSpecialty] = useState('');
  const [reschedDate, setReschedDate] = useState('');
  const [reschedNotes, setReschedNotes] = useState('');
  const [reschedMsg, setReschedMsg] = useState('');

  // LGPD self-service state
  const [lgpdSensitiveToggle, setLgpdSensitiveToggle] = useState(true);
  const [lgpdCommsToggle, setLgpdCommsToggle] = useState(true);
  const [lgpdRevokeOpen, setLgpdRevokeOpen] = useState(false);
  const [lgpdRevokeReason, setLgpdRevokeReason] = useState('');
  const [lgpdActionMsg, setLgpdActionMsg] = useState('');
  const [lgpdActionBusy, setLgpdActionBusy] = useState(false);

  const [publicBrandName, setPublicBrandName] = useState('ClínicaPro');
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    let active = true;
    apiFetch('/api/public/clinic')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const resolved =
          data.siteConfig?.tradeName ||
          data.siteConfig?.clinicName ||
          data.clinicName ||
          'ClínicaPro';
        setPublicBrandName(resolved);
        applyClinicTheme(data.siteConfig?.primaryColor, data.siteConfig?.secondaryColor);
      })
      .catch(() => {
        // Ignore fetch errors silently
      });
    return () => {
      active = false;
    };
  }, []);

  const clinicBrandName =
    portalData?.clinic.tradeName || portalData?.clinic.clinicName || publicBrandName;

  useEffect(() => {
    document.title = `${clinicBrandName} — Portal do Paciente`;
  }, [clinicBrandName]);

  const loadPortal = useCallback(async (authTok: string) => {
    const res = await apiFetch('/api/patient-portal/me', {
      headers: { Authorization: `Bearer ${authTok}` },
    });
    if (res.ok) {
      const data = (await res.json()) as PortalData;
      setPortalData(data);
      setEditPhone(data.patient.phone);
      setEditWhatsapp(data.patient.whatsapp || data.patient.phone);
      setEditEmail(data.patient.email);
      setEditAddress(data.patient.address);
      setLgpdSensitiveToggle(data.patient.lgpdSensitiveHealthConsent ?? true);
      setLgpdCommsToggle(data.patient.lgpdCommunicationsConsent ?? false);
    }
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/patient-portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ protocolCode, contact, birthDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'Não foi possível validar seus dados.');
        toast.error('Acesso não autorizado', data.error);
        return;
      }
      setToken(data.token);
      await loadPortal(data.token);
      toast.success('Acesso liberado ao Portal do Paciente');
    } catch {
      setLoginError('Falha ao conectar ao servidor.');
      toast.error('Falha ao conectar ao servidor');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaveProfileMsg('');
    const res = await apiFetch('/api/patient-portal/me', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phone: editPhone,
        whatsapp: editWhatsapp,
        email: editEmail,
        address: editAddress,
      }),
    });
    if (res.ok) {
      setSaveProfileMsg('Seus dados de contato foram atualizados.');
      toast.success('Dados de contato atualizados');
      await loadPortal(token);
    } else {
      toast.error('Não foi possível atualizar seus dados');
    }
  }

  async function handleReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setReschedMsg('');
    const res = await apiFetch('/api/patient-portal/reschedule-request', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        specialty: reschedSpecialty || 'Reagendamento de Consulta',
        preferredDate: reschedDate,
        notes: reschedNotes,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setReschedMsg(
        `Solicitação registrada sob protocolo ${data.careRequest.protocolCode}. A recepção confirmará o novo horário.`,
      );
      toast.success('Solicitação de reagendamento enviada', data.careRequest.protocolCode);
      setReschedSpecialty('');
      setReschedDate('');
      setReschedNotes('');
      await loadPortal(token);
    } else {
      toast.error('Erro ao enviar solicitação de reagendamento');
    }
  }

  async function handleGrantPatientConsent() {
    if (!token) return;
    setLgpdActionBusy(true);
    setLgpdActionMsg('');
    try {
      const scopes: LgpdConsentScope[] = lgpdSensitiveToggle
        ? ['coleta_dados_cadastrais', 'dados_sensiveis_saude']
        : ['coleta_dados_cadastrais'];
      const res = await apiFetch('/api/patient-portal/lgpd-consent', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          scopes,
          includeCommunications: lgpdCommsToggle,
        }),
      });
      if (res.ok) {
        setLgpdActionMsg('Consentimento LGPD registrado e auditado com sucesso.');
        toast.success('Preferências LGPD registradas');
        setLgpdRevokeOpen(false);
        await loadPortal(token);
      } else {
        toast.error('Não foi possível salvar preferências LGPD');
      }
    } finally {
      setLgpdActionBusy(false);
    }
  }

  async function handleRevokePatientConsent() {
    if (!token) return;
    setLgpdActionBusy(true);
    setLgpdActionMsg('');
    try {
      const res = await apiFetch('/api/patient-portal/lgpd-revoke', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason:
            lgpdRevokeReason.trim() ||
            'Revogação solicitada diretamente pelo titular no Portal do Paciente.',
        }),
      });
      if (res.ok) {
        setLgpdActionMsg(
          'Consentimento revogado. Registros clínicos em prontuário permanecem sob guarda legal CFM.',
        );
        toast.info('Consentimento LGPD revogado');
        setLgpdRevokeOpen(false);
        setLgpdRevokeReason('');
        await loadPortal(token);
      } else {
        toast.error('Erro ao revogar consentimento');
      }
    } finally {
      setLgpdActionBusy(false);
    }
  }

  async function handleDownloadPortability() {
    if (!token) return;
    setLgpdActionBusy(true);
    setLgpdActionMsg('');
    try {
      const res = await apiFetch('/api/patient-portal/lgpd-export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const blob = new Blob([JSON.stringify(data, null, 2)], {
          type: 'application/json;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `meus-dados-lgpd-${portalData?.patient.protocolCode || 'paciente'}.json`;
        link.click();
        URL.revokeObjectURL(url);
        setLgpdActionMsg('Exportação de portabilidade (Art. 18 LGPD) gerada com sucesso.');
        toast.success('Arquivo de portabilidade LGPD gerado');
      } else {
        toast.error('Erro ao exportar dados LGPD');
      }
    } finally {
      setLgpdActionBusy(false);
    }
  }

  if (printableDoc && portalData) {
    return (
      <div className="min-h-screen bg-slate-50 py-8 px-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 max-w-3xl mx-auto space-y-6">
          <div className="no-print flex items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setPrintableDoc(null)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Voltar ao Portal
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Imprimir / Salvar PDF
            </button>
          </div>
          <div className="flex justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{clinicBrandName}</h2>
              <p className="text-xs text-slate-500">
                {portalData.clinic.address} · {portalData.clinic.phone}
              </p>
            </div>
            <div className="text-right font-mono text-xs text-slate-600">
              <p>{printableDoc.verificationCode}</p>
              <p>{new Date(printableDoc.signedAt).toLocaleString('pt-BR')}</p>
            </div>
          </div>
          <div>
            <p className="text-xs font-mono text-[#0284C7]">{printableDoc.type}</p>
            <h3 className="text-lg font-bold text-slate-900">{printableDoc.title}</h3>
            <p className="text-xs text-slate-600 mt-1">
              Paciente: {portalData.patient.fullName} ({portalData.patient.protocolCode})
            </p>
            <pre className="mt-4 whitespace-pre-wrap font-sans text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-5">
              {printableDoc.content}
            </pre>
          </div>
          <div className="pt-8 text-center">
            <div className="w-64 mx-auto border-t border-slate-400 pt-2 text-xs">
              <p className="font-semibold text-slate-900">{printableDoc.doctorName}</p>
              <p className="font-mono text-slate-600">{printableDoc.doctorRegister}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToPublic}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Voltar ao site
            </button>
            <span className="text-slate-300">|</span>
            <span className="font-bold text-slate-900 text-sm sm:text-base">
              {clinicBrandName} · Portal do Paciente
            </span>
          </div>
          {portalData && (
            <button
              type="button"
              onClick={() => {
                setToken(null);
                setPortalData(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sair
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10">
        {!portalData ? (
          <div className="max-w-md mx-auto bg-white border border-slate-200/80 rounded-2xl p-8 sm:p-10 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0EA5E9]">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Acesso Individual Protegido
              </div>
              <h1 className="text-xl font-semibold text-slate-900">Acesse seu histórico e documentos</h1>
              <p className="text-xs text-slate-600">
                Informe seu protocolo individual de paciente (PAC-...), seu e-mail ou telefone
                cadastrado e sua data de nascimento.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Protocolo Individual do Paciente *
                </label>
                <input
                  type="text"
                  required
                  value={protocolCode}
                  onChange={(e) => setProtocolCode(e.target.value)}
                  placeholder="PAC-2026-000000"
                  className="w-full px-3 py-2.5 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  E-mail ou Telefone Cadastrado *
                </label>
                <input
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="seu@email.com ou (11) 9..."
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Data de Nascimento *
                </label>
                <input
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              {loginError && (
                <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
              >
                {loading ? 'Validando...' : 'Entrar no Portal'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-[#0284C7]">{portalData.patient.protocolCode}</p>
                <h1 className="text-lg font-semibold text-slate-900">{portalData.patient.fullName}</h1>
                <p className="text-xs text-slate-500">
                  {portalData.patient.insurance} · {portalData.clinic.clinicName}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['consultas', 'Consultas', Calendar],
                    ['documentos', 'Documentos', FileText],
                    ['exames', 'Exames', UserCheck],
                    ['pagamentos', 'Pagamentos', Wallet],
                    ['dados', 'Meus Dados', ShieldCheck],
                    ['lgpd', 'Privacidade & LGPD', Lock],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap ${
                      activeTab === id
                        ? 'bg-[#0EA5E9] text-white border-[#0EA5E9]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === 'consultas' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Consultas & Solicitações ({portalData.appointments.length + portalData.careRequests.length})
                  </h2>
                  {portalData.appointments.map((a) => (
                    <div key={a.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                      <div className="flex justify-between font-mono text-slate-500">
                        <span>{a.protocolCode}</span>
                        <span>{a.date} · {a.time}</span>
                      </div>
                      <p className="font-semibold text-slate-900 mt-1">{a.doctorNameSnapshot}</p>
                      <p className="text-slate-600">{a.specialty} · Status: {a.status}</p>
                    </div>
                  ))}
                  {portalData.careRequests.map((r) => (
                    <div key={r.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                      <div className="flex justify-between font-mono text-slate-500">
                        <span>{r.protocolCode}</span>
                        <span>Status: {r.status}</span>
                      </div>
                      <p className="font-semibold text-slate-900 mt-1">{r.specialty}</p>
                      <p className="text-slate-600 mt-0.5">{r.notes}</p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleReschedule}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <h2 className="text-sm font-semibold text-slate-900">Solicitar Reagendamento</h2>
                  <input
                    type="text"
                    value={reschedSpecialty}
                    onChange={(e) => setReschedSpecialty(e.target.value)}
                    placeholder="Especialidade ou protocolo da consulta"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="date"
                    value={reschedDate}
                    onChange={(e) => setReschedDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <textarea
                    rows={3}
                    value={reschedNotes}
                    onChange={(e) => setReschedNotes(e.target.value)}
                    placeholder="Preferência de horário ou observação..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  {reschedMsg && (
                    <div className="p-2.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
                      {reschedMsg}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                  >
                    Enviar Solicitação
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'documentos' && (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Documentos, Receitas e Declarações Disponibilizadas
                </h2>
                {portalData.documents.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Nenhum documento liberado pelo seu profissional até o momento.
                  </p>
                ) : (
                  portalData.documents.map((d) => (
                    <div
                      key={d.id}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-mono text-[11px] text-[#0284C7]">{d.verificationCode}</p>
                        <p className="font-semibold text-slate-900">{d.title}</p>
                        <p className="text-slate-500">
                          {d.doctorName} ({d.doctorRegister}) ·{' '}
                          {new Date(d.signedAt).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPrintableDoc(d)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0284C7] bg-white border border-slate-200 hover:bg-sky-50 rounded-lg"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        Visualizar / PDF
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'exames' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">Exames Registrados</h2>
                {portalData.examAnalyses.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">Nenhum exame registrado até o momento.</p>
                ) : (
                  portalData.examAnalyses.map((ex) => (
                    <div key={ex.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                      <p className="font-semibold text-slate-900">{ex.examType}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {ex.createdAt.slice(0, 10)} · {ex.fileName}
                      </p>
                      <p className="text-slate-700 mt-1.5">{ex.extractedSummary}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'pagamentos' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">Pagamentos & Comprovantes</h2>
                {portalData.payments.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">Nenhum lançamento registrado.</p>
                ) : (
                  portalData.payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{p.description}</p>
                        <p className="font-mono text-slate-500">
                          {p.date} · {p.method} ·{' '}
                          {(p.amountCents / 100).toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}{' '}
                          · Status: {p.status}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'dados' && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 max-w-xl"
              >
                <h2 className="text-sm font-semibold text-slate-900">Atualizar Meus Contatos</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Telefone</label>
                    <input
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
                    <input
                      type="text"
                      value={editWhatsapp}
                      onChange={(e) => setEditWhatsapp(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">E-mail</label>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Endereço</label>
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                {saveProfileMsg && (
                  <div className="p-2.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
                    {saveProfileMsg}
                  </div>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                >
                  Salvar Dados Cadastrais
                </button>
              </form>
            )}

            {activeTab === 'lgpd' && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Seus Direitos & Consentimentos LGPD (Lei nº 13.709/2018)
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Gerencie o consentimento para coleta cadastral, dados sensíveis de saúde e
                        portabilidade dos seus dados.
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border self-start ${
                        portalData.patient.lgpdConsentStatus === 'ativo'
                          ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                          : portalData.patient.lgpdConsentStatus === 'revogado'
                            ? 'text-red-800 bg-red-50 border-red-200'
                            : 'text-amber-800 bg-amber-50 border-amber-200'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Status:{' '}
                      {portalData.patient.lgpdConsentStatus === 'ativo'
                        ? 'Consentimento Ativo'
                        : portalData.patient.lgpdConsentStatus === 'revogado'
                          ? 'Consentimento Revogado'
                          : 'Consentimento Pendente'}
                    </span>
                  </div>

                  {portalData.lgpdPolicy && (
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 space-y-1.5">
                      <p className="font-semibold text-slate-900">
                        Encarregado pelo Tratamento de Dados (DPO): {portalData.lgpdPolicy.dpoName} ·{' '}
                        <span className="font-mono text-[#0284C7]">
                          {portalData.lgpdPolicy.dpoEmail}
                        </span>
                      </p>
                      <p>{portalData.lgpdPolicy.policySummary}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        Versão vigente do termo: {portalData.lgpdPolicy.termVersion} · Guarda legal
                        de prontuário: {portalData.lgpdPolicy.retentionYears} anos
                      </p>
                    </div>
                  )}

                  <div className="space-y-2.5 p-4 border border-slate-200 rounded-xl">
                    <p className="text-xs font-semibold text-slate-900">
                      Atualizar ou Renovar Autorizações
                    </p>
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lgpdSensitiveToggle}
                        onChange={(e) => setLgpdSensitiveToggle(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                      />
                      <span>
                        Autorizo o tratamento de dados sensíveis de saúde (prontuário eletrônico,
                        prescrições e análise de exames).
                      </span>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lgpdCommsToggle}
                        onChange={(e) => setLgpdCommsToggle(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                      />
                      <span>
                        Autorizo o envio de lembretes e confirmações de consultas via WhatsApp e
                        e-mail.
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={lgpdActionBusy}
                        onClick={() => void handleGrantPatientConsent()}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
                      >
                        {portalData.patient.lgpdConsentStatus === 'ativo'
                          ? 'Atualizar Preferências LGPD'
                          : 'Conceder Consentimento LGPD'}
                      </button>
                      <button
                        type="button"
                        disabled={lgpdActionBusy}
                        onClick={() => void handleDownloadPortability()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Baixar Meus Dados (Art. 18)
                      </button>
                      {portalData.patient.lgpdConsentStatus === 'ativo' && (
                        <button
                          type="button"
                          onClick={() => setLgpdRevokeOpen((v) => !v)}
                          className="px-4 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                        >
                          Revogar Consentimento
                        </button>
                      )}
                    </div>
                  </div>

                  {lgpdRevokeOpen && (
                    <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-3">
                      <p className="text-xs font-semibold text-red-900">
                        Confirmar Revogação de Consentimento (Art. 8º, §5º LGPD)
                      </p>
                      <p className="text-xs text-red-800">
                        Ao revogar, comunicações e novos usos opcionais serão suspensos. Registros
                        médicos já assinados permanecem preservados em cumprimento à Resolução CFM nº
                        1.821/2007.
                      </p>
                      <input
                        type="text"
                        value={lgpdRevokeReason}
                        onChange={(e) => setLgpdRevokeReason(e.target.value)}
                        placeholder="Motivo opcional da revogação..."
                        className="w-full px-3 py-2 text-xs bg-white border border-red-200 rounded-lg"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={lgpdActionBusy}
                          onClick={() => void handleRevokePatientConsent()}
                          className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
                        >
                          Confirmar Revogação
                        </button>
                        <button
                          type="button"
                          onClick={() => setLgpdRevokeOpen(false)}
                          className="px-3 py-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  {lgpdActionMsg && (
                    <div className="p-3 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
                      {lgpdActionMsg}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Histórico de Termos Registrados ({(portalData.lgpdConsents || []).length})
                  </h3>
                  {(portalData.lgpdConsents || []).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhum termo de consentimento registrado ainda para este protocolo.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {(portalData.lgpdConsents || []).map((c) => (
                        <div
                          key={c.id}
                          className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[#0284C7]">
                              {c.termVersion} · {c.channel.replace('_', ' ')}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-medium ${
                                c.status === 'ativo'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {c.status === 'ativo' ? 'Ativo' : 'Revogado'}
                            </span>
                          </div>
                          <p className="text-slate-700">{c.purpose}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            Registrado em {new Date(c.grantedAt).toLocaleString('pt-BR')} · Base:{' '}
                            {c.legalBasis}
                          </p>
                          {c.revokedAt && (
                            <p className="text-[11px] text-red-700">
                              Revogado em {new Date(c.revokedAt).toLocaleString('pt-BR')}
                              {c.revocationReason ? ` — ${c.revocationReason}` : ''}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-4 mt-auto">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>© {currentYear} {clinicBrandName}</span>
          <span>
            Sistema desenvolvido por{' '}
            <span className="font-semibold text-slate-700 tracking-tight">Synapse Automação</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
