import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import type {
  AuditLogEntry,
  LgpdConsentRecord,
  LgpdConsentScope,
  LgpdPolicyConfig,
  StaffRole,
} from '../types.ts';

interface LgpdOverviewResponse {
  policy: LgpdPolicyConfig;
  summary: {
    totalPatients: number;
    consentedPatients: number;
    pendingPatients: number;
    revokedPatients: number;
    totalConsents: number;
    activeConsents: number;
    revokedConsents: number;
    auditLogsCount: number;
  };
  consents: LgpdConsentRecord[];
  pendingPatientsList: Array<{
    id: string;
    fullName: string;
    protocolCode?: string;
    phone: string;
    lgpdConsentStatus: 'pendente' | 'ativo' | 'revogado';
  }>;
  auditLogs: AuditLogEntry[];
}

const SCOPE_LABELS: Record<LgpdConsentScope, string> = {
  coleta_dados_cadastrais: 'Coleta Cadastral',
  dados_sensiveis_saude: 'Dados Sensíveis de Saúde',
  teleatendimento_ia: 'IA & Transcrição SOAP',
  comunicacoes_clinicas: 'Comunicações WhatsApp/E-mail',
};

const CHANNEL_LABELS: Record<LgpdConsentRecord['channel'], string> = {
  site_publico: 'Site Público',
  recepcao: 'Recepção',
  portal_paciente: 'Portal do Paciente',
  prontuario_ia: 'Prontuário / IA',
};

const ROLE_LABELS: Record<StaffRole | 'patient', string> = {
  developer: 'Desenvolvedor',
  owner: 'Proprietário',
  manager: 'Gerente',
  doctor: 'Médico(a)',
  dentist: 'Dentista',
  health_pro: 'Prof. de Saúde',
  reception: 'Recepção',
  patient: 'Paciente',
};

export function LgpdComplianceTab({ onRefreshPatients }: { onRefreshPatients?: () => void }) {
  const { authFetch, user } = useAuth();
  const toast = useToast();
  const canEditPolicy = user?.role === 'developer' || user?.role === 'owner';
  const canRevoke =
    user?.role === 'developer' || user?.role === 'owner' || user?.role === 'manager';

  const [subTab, setSubTab] = useState<'consents' | 'audit' | 'policy'>('consents');
  const [data, setData] = useState<LgpdOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Consent filters & revoke state
  const [consentQuery, setConsentQuery] = useState('');
  const [consentStatusFilter, setConsentStatusFilter] = useState<'all' | 'ativo' | 'revogado'>('all');
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [collectingPatientId, setCollectingPatientId] = useState<string | null>(null);

  // Audit filters
  const [auditQuery, setAuditQuery] = useState('');
  const [auditCategory, setAuditCategory] = useState<'all' | 'lgpd' | 'clinical' | 'admin'>('all');

  // Policy form
  const [dpoName, setDpoName] = useState('');
  const [dpoEmail, setDpoEmail] = useState('');
  const [termVersion, setTermVersion] = useState('v2026.1');
  const [retentionYears, setRetentionYears] = useState(20);
  const [policySummary, setPolicySummary] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/lgpd/overview');
      if (res.ok) {
        const json = (await res.json()) as LgpdOverviewResponse;
        setData(json);
        setDpoName(json.policy.dpoName);
        setDpoEmail(json.policy.dpoEmail);
        setTermVersion(json.policy.termVersion);
        setRetentionYears(json.policy.retentionYears);
        setPolicySummary(json.policy.policySummary);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleCollectPendingConsent(patientId: string) {
    setErrorMsg('');
    setFeedback('');
    setCollectingPatientId(patientId);
    try {
      const res = await authFetch('/api/admin/lgpd/consents', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          channel: 'recepcao',
          scopes: ['coleta_dados_cadastrais', 'dados_sensiveis_saude'],
          includeCommunications: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Erro ao registrar consentimento.');
        toast.error('Erro ao registrar consentimento', json.error);
        return;
      }
      setFeedback('Consentimento LGPD coletado e registrado no log legal de auditoria.');
      toast.success('Consentimento LGPD registrado', 'Evento gravado no log legal.');
      await loadOverview();
      onRefreshPatients?.();
    } finally {
      setCollectingPatientId(null);
    }
  }

  async function handleRevokeConsent(consentId: string) {
    setErrorMsg('');
    setFeedback('');
    const res = await authFetch(`/api/admin/lgpd/consents/${consentId}/revoke`, {
      method: 'PATCH',
      body: JSON.stringify({
        reason:
          revokeReason.trim() || 'Revogação administrativa registrada em atendimento ao titular.',
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || 'Não foi possível revogar o consentimento.');
      toast.error('Não foi possível revogar', json.error);
      return;
    }
    setRevokingId(null);
    setRevokeReason('');
    setFeedback('Consentimento revogado com sucesso e registrado nos logs legais.');
    toast.warning('Consentimento revogado', 'Alteração registrada nos logs legais.');
    await loadOverview();
    onRefreshPatients?.();
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    setSavingPolicy(true);
    try {
      const res = await authFetch('/api/admin/lgpd/policy', {
        method: 'PATCH',
        body: JSON.stringify({
          dpoName,
          dpoEmail,
          termVersion,
          retentionYears,
          policySummary,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Erro ao salvar política LGPD.');
        toast.error('Erro ao salvar política LGPD', json.error);
        return;
      }
      setFeedback('Política LGPD, versão do termo e Encarregado (DPO) atualizados com sucesso.');
      toast.success('Política LGPD atualizada', `Termo ${termVersion} · ${dpoName}`);
      await loadOverview();
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleExportLegalJson() {
    setErrorMsg('');
    const res = await authFetch('/api/admin/lgpd/audit-export');
    if (!res.ok) {
      setErrorMsg('Não foi possível exportar o relatório legal.');
      toast.error('Erro ao exportar relatório legal');
      return;
    }
    const snapshot = await res.json();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-conformidade-lgpd-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Relatório legal LGPD (JSON) exportado e evento auditado.');
    toast.success('Relatório legal LGPD exportado');
    await loadOverview();
  }

  function handleExportCsv(logs: AuditLogEntry[]) {
    const header = ['Data/Hora', 'Acao', 'Responsavel', 'Perfil', 'Base Legal', 'IP', 'Resumo'];
    const escapeCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
    const rows = logs.map((l) =>
      [
        new Date(l.timestamp).toLocaleString('pt-BR'),
        l.action,
        l.actorName,
        ROLE_LABELS[l.actorRole] || l.actorRole,
        l.legalBasis || 'Legítimo Interesse / Tutela da Saúde',
        l.ipAddress || 'interno',
        l.summary,
      ]
        .map(escapeCsv)
        .join(';'),
    );
    const csv = '\uFEFF' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs-auditoria-lgpd-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading || !data) {
    return <div className="h-56 bg-white border border-slate-200/80 rounded-2xl animate-pulse" />;
  }

  const filteredConsents = data.consents.filter((c) => {
    if (consentStatusFilter !== 'all' && c.status !== consentStatusFilter) return false;
    if (!consentQuery.trim()) return true;
    const q = consentQuery.trim().toLowerCase();
    return (
      c.patientNameSnapshot.toLowerCase().includes(q) ||
      (c.patientProtocolSnapshot || '').toLowerCase().includes(q) ||
      c.termVersion.toLowerCase().includes(q) ||
      c.channel.toLowerCase().includes(q)
    );
  });

  const filteredLogs = data.auditLogs.filter((log) => {
    if (auditCategory === 'lgpd' && !log.action.startsWith('LGPD_') && log.targetType !== 'lgpd_consent') {
      return false;
    }
    if (
      auditCategory === 'clinical' &&
      !log.action.startsWith('EHR_') &&
      !log.action.startsWith('AI_') &&
      log.targetType !== 'medical_record'
    ) {
      return false;
    }
    if (
      auditCategory === 'admin' &&
      (log.action.startsWith('LGPD_') || log.action.startsWith('EHR_') || log.action.startsWith('AI_'))
    ) {
      return false;
    }
    if (!auditQuery.trim()) return true;
    const q = auditQuery.trim().toLowerCase();
    return (
      log.summary.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      (log.legalBasis || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pacientes Consentidos</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {data.summary.consentedPatients}
            <span className="text-xs font-normal text-slate-500 ml-1">
              / {data.summary.totalPatients}
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pendências LGPD</span>
            <ShieldAlert className="w-4 h-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono text-amber-700 tabular-nums">
            {data.summary.pendingPatients}
          </p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Termos Revogados</span>
            <Lock className="w-4 h-4 text-red-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono text-red-700 tabular-nums">
            {data.summary.revokedPatients}
          </p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Eventos Auditados</span>
            <ShieldCheck className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {data.summary.auditLogsCount}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
          {(
            [
              ['consents', 'Consentimentos & Pendências', UserCheck],
              ['audit', 'Logs de Auditoria Legal', ShieldCheck],
              ['policy', 'Política, DPO & Retenção', Settings],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                subTab === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportCsv(filteredLogs)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => void handleExportLegalJson()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Exportar Relatório Legal (JSON)
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="p-3.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl">
          {errorMsg}
        </div>
      )}

      {/* SubTab 1: Consents & Pending */}
      {subTab === 'consents' && (
        <div className="space-y-5">
          {data.pendingPatientsList.length > 0 && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-amber-950">
                    Pacientes com Consentimento Pendente ou Revogado ({data.pendingPatientsList.length})
                  </h3>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.pendingPatientsList.map((pat) => (
                  <div
                    key={pat.id}
                    className="bg-white border border-amber-200/80 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{pat.fullName}</p>
                      <p className="font-mono text-slate-500">
                        {pat.protocolCode || pat.id} · {pat.phone} · Status:{' '}
                        {pat.lgpdConsentStatus}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={collectingPatientId === pat.id}
                      onClick={() => void handleCollectPendingConsent(pat.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg shrink-0"
                    >
                      {collectingPatientId === pat.id ? 'Registrando...' : 'Coletar Consentimento'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Termos de Consentimento Registrados ({filteredConsents.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={consentQuery}
                    onChange={(e) => setConsentQuery(e.target.value)}
                    placeholder="Buscar paciente ou protocolo..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <select
                  value={consentStatusFilter}
                  onChange={(e) =>
                    setConsentStatusFilter(e.target.value as 'all' | 'ativo' | 'revogado')
                  }
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="all">Todos os status</option>
                  <option value="ativo">Ativos</option>
                  <option value="revogado">Revogados</option>
                </select>
              </div>
            </div>

            {filteredConsents.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Nenhum registro de consentimento LGPD localizado para os filtros aplicados.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredConsents.map((c) => (
                  <div key={c.id} className="py-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 text-sm">
                            {c.patientNameSnapshot}
                          </span>
                          {c.patientProtocolSnapshot && (
                            <span className="font-mono text-[#0284C7]">
                              {c.patientProtocolSnapshot}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded font-medium ${
                              c.status === 'ativo'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-red-50 text-red-800 border border-red-200'
                            }`}
                          >
                            {c.status === 'ativo' ? 'Ativo' : 'Revogado'}
                          </span>
                        </div>
                        <p className="text-slate-600 mt-1">{c.purpose}</p>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {c.scopes.map((s) => (
                            <span
                              key={s}
                              className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px]"
                            >
                              {SCOPE_LABELS[s] || s}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-slate-500 space-y-0.5">
                        <p>{new Date(c.grantedAt).toLocaleString('pt-BR')}</p>
                        <p>
                          Canal: {CHANNEL_LABELS[c.channel]} · Termo {c.termVersion}
                        </p>
                        {c.ipAddress && <p>IP: {c.ipAddress}</p>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                      <span>
                        Base legal: <strong className="text-slate-700">{c.legalBasis}</strong> ·
                        Coletado por {c.collectedBy}
                      </span>
                      {canRevoke && c.status === 'ativo' && revokingId !== c.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokingId(c.id);
                            setRevokeReason('');
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                        >
                          Revogar Termo
                        </button>
                      )}
                    </div>

                    {revokingId === c.id && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={revokeReason}
                          onChange={(e) => setRevokeReason(e.target.value)}
                          placeholder="Motivo da revogação (Art. 8º, §5º LGPD)..."
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-red-200 rounded-lg"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRevokeConsent(c.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
                          >
                            Confirmar Revogação
                          </button>
                          <button
                            type="button"
                            onClick={() => setRevokingId(null)}
                            className="px-2.5 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    {c.revokedAt && (
                      <p className="text-[11px] text-red-700">
                        Revogado em {new Date(c.revokedAt).toLocaleString('pt-BR')}
                        {c.revocationReason ? ` — Motivo: ${c.revocationReason}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SubTab 2: Legal Audit Trail */}
      {subTab === 'audit' && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Registro Legal de Auditoria & Rastreabilidade (Art. 37 LGPD)
              </h3>
              <p className="text-xs text-slate-500">
                Logs imutáveis de consentimentos, acessos a prontuários, evoluções e exportações.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={auditCategory}
                onChange={(e) =>
                  setAuditCategory(e.target.value as 'all' | 'lgpd' | 'clinical' | 'admin')
                }
                className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="all">Todas as categorias</option>
                <option value="lgpd">Consentimentos & LGPD</option>
                <option value="clinical">Prontuários & IA</option>
                <option value="admin">Cadastros & Agenda</option>
              </select>
              <input
                type="search"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder="Filtrar por ação, base legal ou responsável..."
                className="w-full sm:w-64 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Nenhum evento de auditoria registrado para o filtro atual.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-medium text-slate-900">{log.summary}</p>
                    <p className="text-slate-500 font-mono">
                      {log.action} · {log.actorName} ({ROLE_LABELS[log.actorRole] || log.actorRole})
                      {log.ipAddress ? ` · IP ${log.ipAddress}` : ''}
                    </p>
                    {log.legalBasis && (
                      <p className="text-[11px] text-[#0284C7]">Base legal: {log.legalBasis}</p>
                    )}
                  </div>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {new Date(log.timestamp).toLocaleString('pt-BR')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SubTab 3: Governance Policy & DPO */}
      {subTab === 'policy' && (
        <form
          onSubmit={handleSavePolicy}
          className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-4 max-w-2xl"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Governança LGPD, Encarregado (DPO) e Política de Retenção
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Dados exibidos nos formulários públicos, portal do paciente e relatórios de
              conformidade legal.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do Encarregado (DPO) *
              </label>
              <input
                type="text"
                required
                disabled={!canEditPolicy}
                value={dpoName}
                onChange={(e) => setDpoName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                E-mail do Canal LGPD / DPO *
              </label>
              <input
                type="email"
                required
                disabled={!canEditPolicy}
                value={dpoEmail}
                onChange={(e) => setDpoEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Versão Vigente do Termo *
              </label>
              <input
                type="text"
                required
                disabled={!canEditPolicy}
                value={termVersion}
                onChange={(e) => setTermVersion(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Guarda Legal de Prontuário (Anos · CFM)
              </label>
              <input
                type="number"
                min={5}
                max={50}
                disabled={!canEditPolicy}
                value={retentionYears}
                onChange={(e) => setRetentionYears(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Resumo da Política de Privacidade
              </label>
              <textarea
                rows={4}
                disabled={!canEditPolicy}
                value={policySummary}
                onChange={(e) => setPolicySummary(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>

          {canEditPolicy ? (
            <button
              type="submit"
              disabled={savingPolicy}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
            >
              {savingPolicy ? 'Salvando política...' : 'Salvar Política & DPO'}
            </button>
          ) : (
            <p className="text-xs text-slate-500">
              Somente o Proprietário ou Desenvolvedor pode alterar as configurações de DPO e
              versão do termo.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
