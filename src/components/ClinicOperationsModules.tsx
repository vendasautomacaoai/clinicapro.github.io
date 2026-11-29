import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Plus,
  Send,
  Settings,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { resolveAppPath } from '../lib/apiClient.ts';
import type {
  Appointment,
  AutomationSettings,
  ClinicUnit,
  FinancialEntryKind,
  FinancialStatus,
  FinancialTransaction,
  InternalChatMessage,
  Patient,
  PaymentMethod,
  WhatsAppMessageLog,
  WhatsAppTemplate,
} from '../types.ts';

function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

interface FinanceModuleProps {
  patients: Patient[];
  units: ClinicUnit[];
}

export function FinanceModuleTab({ patients, units }: FinanceModuleProps) {
  const { authFetch } = useAuth();
  const toast = useToast();
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [summary, setSummary] = useState({
    revenuePaidCents: 0,
    revenuePendingCents: 0,
    expensesPaidCents: 0,
    netBalanceCents: 0,
  });
  const [kind, setKind] = useState<FinancialEntryKind>('receita');
  const [description, setDescription] = useState('');
  const [amountReais, setAmountReais] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('PIX');
  const [status, setStatus] = useState<FinancialStatus>('pago');
  const [patientId, setPatientId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadFinance = useCallback(async () => {
    const res = await authFetch('/api/admin/financial');
    if (res.ok) {
      const data = await res.json();
      setTransactions(data.transactions || []);
      setSummary(data.summary);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    const amountCents = Math.round((Number(amountReais.replace(',', '.')) || 0) * 100);
    const res = await authFetch('/api/admin/financial', {
      method: 'POST',
      body: JSON.stringify({
        kind,
        description,
        amountCents,
        method,
        status,
        patientId: patientId || undefined,
        unitId: unitId || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Erro ao registrar lançamento.');
      toast.error('Erro ao registrar lançamento', data.error);
      return;
    }
    setDescription('');
    setAmountReais('');
    setFeedback('Lançamento registrado no caixa da clínica.');
    toast.success('Lançamento financeiro registrado', formatBrl(amountCents));
    await loadFinance();
  }

  async function handleChangeStatus(id: string, nextStatus: FinancialStatus) {
    const res = await authFetch(`/api/admin/financial/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast.success('Status financeiro atualizado', `Alterado para ${nextStatus}.`);
      await loadFinance();
    } else {
      toast.error('Não foi possível alterar o status financeiro');
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Receitas Recebidas</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-600 tabular-nums">
            {formatBrl(summary.revenuePaidCents)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Receitas em Aberto</p>
          <p className="mt-1 font-mono text-xl font-semibold text-amber-600 tabular-nums">
            {formatBrl(summary.revenuePendingCents)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Despesas Pagas</p>
          <p className="mt-1 font-mono text-xl font-semibold text-red-700 tabular-nums">
            {formatBrl(summary.expensesPaidCents)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Saldo Operacional</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatBrl(summary.netBalanceCents)}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo</label>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as FinancialEntryKind)}
            className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="receita">Receita (Consulta/Proc.)</option>
            <option value="despesa">Despesa da Clínica</option>
          </select>
        </div>
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Descrição *</label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex: Consulta Cardiologia / Insumos"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Valor (R$) *</label>
          <input
            type="text"
            required
            value={amountReais}
            onChange={(e) => setAmountReais(e.target.value)}
            placeholder="350,00"
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Forma</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="PIX">PIX</option>
            <option value="Cartão Crédito">Cartão Crédito</option>
            <option value="Cartão Débito">Cartão Débito</option>
            <option value="Boleto">Boleto</option>
            <option value="Convênio">Convênio</option>
            <option value="Dinheiro">Dinheiro</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as FinancialStatus)}
            className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="pago">Pago</option>
            <option value="pendente">Pendente</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Paciente (opcional)
          </label>
          <select
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
            className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="">Sem vínculo com paciente</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Unidade (opcional)
          </label>
          <select
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="">Unidade Principal</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-2 flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
          >
            <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
            Registrar Lançamento
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        <div className="divide-y divide-slate-100">
          {transactions.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              Nenhum lançamento financeiro registrado ainda.
            </p>
          ) : (
            transactions.map((t) => (
              <div
                key={t.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {t.kind === 'receita' ? '+' : '−'} {formatBrl(t.amountCents)} · {t.description}
                  </p>
                  <p className="text-slate-500 font-mono mt-0.5">
                    {t.date} · {t.method} {t.patientName ? `· ${t.patientName}` : ''}{' '}
                    {t.unitName ? `· ${t.unitName}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={t.status}
                    onChange={(e) => void handleChangeStatus(t.id, e.target.value as FinancialStatus)}
                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="pago">Pago</option>
                    <option value="reembolsado">Reembolsado</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function WhatsAppAndChatTab({
  patients,
  appointments = [],
  clinicName = 'ClínicaPro',
}: {
  patients: Patient[];
  appointments?: Appointment[];
  clinicName?: string;
}) {
  const { authFetch, user } = useAuth();
  const toast = useToast();
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [logs, setLogs] = useState<WhatsAppMessageLog[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('Mensagem Direta');
  const [messageText, setMessageText] = useState('');
  const [waMeFallback, setWaMeFallback] = useState('');
  const [waStatus, setWaStatus] = useState('');

  // Internal Chat
  const [channel, setChannel] = useState<'Geral' | 'Recepção' | 'Corpo Clínico' | 'Administração'>(
    'Geral',
  );
  const [chatMessages, setChatMessages] = useState<InternalChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');

  const loadComms = useCallback(async () => {
    const [waRes, chatRes] = await Promise.all([
      authFetch('/api/admin/whatsapp'),
      authFetch(`/api/admin/chat?channel=${encodeURIComponent(channel)}`),
    ]);
    if (waRes.ok) {
      const waData = await waRes.json();
      setTemplates(waData.templates || []);
      setLogs(waData.logs || []);
    }
    if (chatRes.ok) {
      const cData = await chatRes.json();
      setChatMessages(cData.messages || []);
    }
  }, [authFetch, channel]);

  useEffect(() => {
    void loadComms();
  }, [loadComms]);

  function handlePickPatient(id: string) {
    setSelectedPatientId(id);
    const p = patients.find((item) => item.id === id);
    if (p) {
      setRecipientName(p.fullName);
      setRecipientPhone(p.whatsapp || p.phone);
    }
  }

  function applyTemplate(tpl: WhatsAppTemplate) {
    setSelectedTemplate(tpl.name);
    const first = recipientName ? recipientName.split(' ')[0] : 'Paciente';
    const nextApt = selectedPatientId
      ? appointments
          .filter(
            (a) =>
              a.patientId === selectedPatientId &&
              a.status !== 'cancelado' &&
              a.status !== 'falta',
          )
          .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0]
      : undefined;
    const brDate = nextApt?.date ? nextApt.date.split('-').reverse().join('/') : 'a confirmar';
    const text = tpl.body
      .replace(/\{\{paciente\}\}/g, first)
      .replace(/\{nome\}/g, first)
      .replace(/\{\{clinica\}\}/g, clinicName || 'ClínicaPro')
      .replace(/\{\{profissional\}\}/g, nextApt?.doctorNameSnapshot || 'nossa equipe clínica')
      .replace(/\{\{data\}\}/g, brDate)
      .replace(/\{\{horario\}\}/g, nextApt?.time || 'a confirmar')
      .replace(/\{\{protocolo\}\}/g, nextApt?.protocolCode || 'em atendimento')
      .replace(/\{\{link\}\}/g, `${window.location.origin}${resolveAppPath('/portal')}`);
    setMessageText(text);
  }

  async function handleSendWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    setWaStatus('');
    setWaMeFallback('');
    const res = await authFetch('/api/admin/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify({
        patientId: selectedPatientId || undefined,
        recipientName,
        recipientPhone,
        templateName: selectedTemplate,
        message: messageText,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setWaStatus(data.error || 'Erro ao preparar mensagem.');
      toast.error('Erro ao preparar mensagem WhatsApp', data.error);
      return;
    }
    if (data.waMeUrl) {
      setWaMeFallback(data.waMeUrl);
      setWaStatus('Mensagem pronta! Clique no botão abaixo para abrir no WhatsApp.');
    }
    toast.success('Atendimento WhatsApp registrado', recipientName || recipientPhone);
    setMessageText('');
    await loadComms();
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const res = await authFetch('/api/admin/chat', {
      method: 'POST',
      body: JSON.stringify({ channel, content: chatInput.trim() }),
    });
    if (res.ok) {
      setChatInput('');
      await loadComms();
    } else {
      toast.error('Falha ao enviar mensagem no chat interno');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* WhatsApp Central */}
      <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Central de WhatsApp Clínico</h3>
            <p className="text-xs text-slate-500">
              Selecione um modelo, personalize e abra o atendimento direto no WhatsApp com histórico registrado.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="px-2.5 py-1 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md transition-colors"
            >
              {tpl.name}
            </button>
          ))}
        </div>

        <form onSubmit={handleSendWhatsApp} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={selectedPatientId}
              onChange={(e) => handlePickPatient(e.target.value)}
              className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="">Escolher paciente...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Nome do destinatário"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="WhatsApp com DDD"
              className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={3}
            required
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Digite ou selecione um modelo acima..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          {waStatus && (
            <div className="p-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
              <span>{waStatus}</span>
              {waMeFallback && (
                <a
                  href={waMeFallback}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1 font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                >
                  Abrir no WhatsApp
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Enviar / Gerar Atendimento
            </button>
          </div>
        </form>

        <div className="pt-2 border-t border-slate-100 space-y-2 max-h-56 overflow-y-auto">
          <p className="text-xs font-semibold text-slate-700">Histórico de Envios ({logs.length})</p>
          {logs.map((l) => (
            <div key={l.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <div className="flex justify-between font-mono text-[11px] text-slate-500">
                <span>
                  {l.recipientName} ({l.recipientPhone})
                </span>
                <span>{new Date(l.sentAt).toLocaleTimeString('pt-BR')}</span>
              </div>
              <p className="text-slate-700 mt-1">{l.message}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Internal Team Chat */}
      <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 flex flex-col h-[540px]">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">Chat Interno da Equipe</h3>
          </div>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as typeof channel)}
            className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md"
          >
            <option value="Geral">Canal Geral</option>
            <option value="Recepção">Recepção</option>
            <option value="Corpo Clínico">Corpo Clínico</option>
            <option value="Administração">Administração</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {chatMessages.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-10">
              Nenhuma mensagem neste canal ainda.
            </p>
          ) : (
            chatMessages.map((m) => {
              const mine = m.senderId === user?.id;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-lg border text-xs ${
                    mine
                      ? 'bg-sky-50 border-sky-200 ml-6'
                      : 'bg-slate-50 border-slate-200 mr-6'
                  }`}
                >
                  <div className="flex justify-between gap-2 text-[11px] text-slate-500 mb-1">
                    <span className="font-semibold text-slate-800">{m.senderName}</span>
                    <span className="font-mono">
                      {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-slate-800">{m.content}</p>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSendChat} className="pt-3 mt-3 border-t border-slate-100 flex gap-2">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={`Mensagem para #${channel}...`}
            className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
          >
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}

export function UnitsReportsAndAutomationsTab({
  units,
  appointments,
  onUnitsUpdated,
}: {
  units: ClinicUnit[];
  appointments: Appointment[];
  onUnitsUpdated: () => void;
}) {
  const { authFetch, user } = useAuth();
  const toast = useToast();
  const canEdit = user?.role === 'developer' || user?.role === 'owner' || user?.role === 'manager';
  const [unitName, setUnitName] = useState('');
  const [unitAddress, setUnitAddress] = useState('');
  const [unitPhone, setUnitPhone] = useState('');
  const [automations, setAutomations] = useState<AutomationSettings | null>(null);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!canEdit) return;
    let active = true;
    async function loadAuto() {
      const res = await authFetch('/api/admin/automations');
      if (res.ok && active) {
        const data = await res.json();
        setAutomations(data.automations);
      }
    }
    void loadAuto();
    return () => {
      active = false;
    };
  }, [authFetch, canEdit]);

  async function handleAddUnit(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/units', {
      method: 'POST',
      body: JSON.stringify({ name: unitName, address: unitAddress, phone: unitPhone }),
    });
    if (res.ok) {
      toast.success('Unidade adicionada', unitName);
      setUnitName('');
      setUnitAddress('');
      setUnitPhone('');
      onUnitsUpdated();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error('Erro ao adicionar unidade', err.error);
    }
  }

  async function handleDeleteUnit(id: string) {
    const res = await authFetch(`/api/admin/units/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast.info('Unidade removida');
      onUnitsUpdated();
    } else {
      toast.error('Não foi possível excluir a unidade');
    }
  }

  async function handleSaveAutomations(next: AutomationSettings) {
    setAutomations(next);
    const res = await authFetch('/api/admin/automations', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
    if (res.ok) {
      setSavedMsg('Automações clínicas atualizadas.');
      toast.success('Automações clínicas atualizadas');
    } else {
      toast.error('Erro ao salvar automações');
    }
  }

  // Operational metrics by specialty
  const specialtyCounts = appointments.reduce<Record<string, number>>((acc, a) => {
    const key = a.specialty || 'Geral';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const maxSpecCount = Math.max(1, ...Object.values(specialtyCounts));

  return (
    <div className="space-y-6">
      {/* Operational Reports */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <BarChart3 className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">
            Relatórios Operacionais (Por Especialidade & Comparecimento)
          </h3>
        </div>
        {Object.keys(specialtyCounts).length === 0 ? (
          <p className="text-xs text-slate-500">
            Os gráficos operacionais serão preenchidos conforme novos agendamentos forem registrados.
          </p>
        ) : (
          <div className="space-y-2.5">
            {Object.entries(specialtyCounts).map(([spec, count]) => (
              <div key={spec} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-800">{spec}</span>
                  <span className="font-mono text-slate-600 tabular-nums">{count} consultas</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0EA5E9] rounded-full"
                    style={{ width: `${Math.round((count / maxSpecCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Multi-Unit Management */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Building2 className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">Unidades & Filiais</h3>
        </div>

        {canEdit && (
          <form onSubmit={handleAddUnit} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              required
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              placeholder="Nome da Unidade (Ex: Filial Centro)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              value={unitAddress}
              onChange={(e) => setUnitAddress(e.target.value)}
              placeholder="Endereço completo"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg sm:col-span-2"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={unitPhone}
                onChange={(e) => setUnitPhone(e.target.value)}
                placeholder="Telefone"
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {units.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma filial adicional cadastrada (Matriz ativa).</p>
          ) : (
            units.map((u) => (
              <div
                key={u.id}
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-start justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">{u.name}</p>
                  <p className="text-slate-600 mt-0.5">{u.address}</p>
                  {u.phone && <p className="font-mono text-slate-500 mt-0.5">{u.phone}</p>}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    aria-label={`Excluir ${u.name}`}
                    onClick={() => void handleDeleteUnit(u.id)}
                    className="p-1.5 text-slate-400 hover:text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Operational Automations */}
      {canEdit && automations && (
        <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Preferências de Rotina & Alertas</h3>
                <p className="text-[11px] text-slate-500">
                  Configurações operacionais salvas para fluxos de recepção, retornos e cobrança.
                </p>
              </div>
            </div>
            {savedMsg && <span className="text-[11px] font-medium text-emerald-700">{savedMsg}</span>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1">
            {(
              [
                ['appointmentConfirmation', 'Confirmação automática de consulta'],
                ['reminders24h', 'Lembrete 24h antes do atendimento'],
                ['waitlistAutoNotify', 'Aviso para lista de espera em cancelamentos'],
                ['returnNotices', 'Lembretes de retorno programado'],
                ['postConsultFollowUp', 'Acompanhamento pós-consulta'],
                ['pendingPaymentAlerts', 'Avisos de pagamentos em aberto'],
                ['birthdayGreetingsWithConsent', 'Felicitações de aniversário (com consentimento)'],
                ['internalAdminAlerts', 'Alertas operacionais para administração'],
              ] as Array<[keyof AutomationSettings, string]>
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between text-xs text-slate-700 py-1.5 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={automations[key]}
                  onChange={(e) =>
                    void handleSaveAutomations({ ...automations, [key]: e.target.checked })
                  }
                  className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                />
              </label>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
