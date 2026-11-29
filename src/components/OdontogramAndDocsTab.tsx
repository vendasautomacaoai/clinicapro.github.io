import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import type {
  ClinicalDocument,
  ClinicalDocumentType,
  DentalOdontogram,
  DentalTreatmentItem,
  Patient,
  PublicSiteConfig,
  ToothCondition,
} from '../types.ts';

interface OdontogramAndDocsTabProps {
  patients: Patient[];
  siteConfig?: PublicSiteConfig | null;
  initialPatientId?: string;
}

const UPPER_RIGHT = [18, 17, 16, 15, 14, 13, 12, 11];
const UPPER_LEFT = [21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_RIGHT = [48, 47, 46, 45, 44, 43, 42, 41];
const LOWER_LEFT = [31, 32, 33, 34, 35, 36, 37, 38];

const CONDITION_META: Record<
  ToothCondition,
  { label: string; badge: string }
> = {
  higido: { label: 'Hígido', badge: 'bg-white border-slate-300 text-slate-800' },
  carie: { label: 'Cárie', badge: 'bg-red-50 border-red-400 text-red-900' },
  restauracao: { label: 'Restauração', badge: 'bg-sky-50 border-sky-400 text-sky-900' },
  canal: { label: 'Endodontia (Canal)', badge: 'bg-amber-50 border-amber-400 text-amber-900' },
  coroa: { label: 'Coroa / Prótese', badge: 'bg-indigo-50 border-indigo-400 text-indigo-900' },
  implante: { label: 'Implante', badge: 'bg-sky-50 border-sky-500 text-sky-900' },
  extracao: { label: 'Extração / Ausente', badge: 'bg-slate-200 border-slate-500 text-slate-700 line-through' },
};

const DOC_TYPES: ClinicalDocumentType[] = [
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

function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function OdontogramAndDocsTab({
  patients,
  siteConfig,
  initialPatientId,
}: OdontogramAndDocsTabProps) {
  const { authFetch } = useAuth();
  const toast = useToast();
  const [selectedPatientId, setSelectedPatientId] = useState(
    initialPatientId || patients[0]?.id || '',
  );
  const [subView, setSubView] = useState<'odontogram' | 'documents'>('odontogram');

  // Odontogram State
  const [odontogram, setOdontogram] = useState<DentalOdontogram | null>(null);
  const [activeTooth, setActiveTooth] = useState<number>(11);
  const [toothCondition, setToothCondition] = useState<ToothCondition>('higido');
  const [toothNotes, setToothNotes] = useState('');
  const [newProc, setNewProc] = useState('');
  const [newProcValueReais, setNewProcValueReais] = useState('');
  const [newProcStatus, setNewProcStatus] = useState<DentalTreatmentItem['status']>('planejado');
  const [savingOdonto, setSavingOdonto] = useState(false);
  const [odontoMsg, setOdontoMsg] = useState('');

  // Documents State
  const [documents, setDocuments] = useState<ClinicalDocument[]>([]);
  const [docType, setDocType] = useState<ClinicalDocumentType>('Receita médica');
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [releasedToPatient, setReleasedToPatient] = useState(true);
  const [docError, setDocError] = useState('');
  const [docSuccess, setDocSuccess] = useState('');
  const [issuingDoc, setIssuingDoc] = useState(false);
  const [printableDoc, setPrintableDoc] = useState<ClinicalDocument | null>(null);

  const selectedPatient = patients.find((p) => p.id === selectedPatientId) || null;

  useEffect(() => {
    if (!selectedPatientId && patients[0]?.id) {
      setSelectedPatientId(patients[0].id);
    }
  }, [patients, selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) return;
    let active = true;
    async function loadPatientAssets() {
      const [odRes, docRes] = await Promise.all([
        authFetch(`/api/admin/patients/${selectedPatientId}/odontogram`),
        authFetch(`/api/admin/patients/${selectedPatientId}/documents`),
      ]);
      if (odRes.ok && active) {
        const odData = (await odRes.json()) as { odontogram: DentalOdontogram };
        setOdontogram(odData.odontogram);
      }
      if (docRes.ok && active) {
        const docData = (await docRes.json()) as { documents: ClinicalDocument[] };
        setDocuments(docData.documents || []);
      }
    }
    void loadPatientAssets();
    return () => {
      active = false;
    };
  }, [selectedPatientId, authFetch]);

  function handleSelectTooth(num: number) {
    setActiveTooth(num);
    const existing = odontogram?.teeth?.[num];
    setToothCondition(existing?.condition || 'higido');
    setToothNotes(existing?.notes || '');
  }

  function handleApplyTooth() {
    if (!odontogram) return;
    const nextTeeth = { ...odontogram.teeth };
    nextTeeth[activeTooth] = {
      condition: toothCondition,
      notes: toothNotes.trim() || undefined,
    };
    setOdontogram({ ...odontogram, teeth: nextTeeth });
  }

  function handleAddTreatment() {
    if (!odontogram || !newProc.trim()) return;
    const valCents = Math.max(0, Math.round((Number(newProcValueReais.replace(',', '.')) || 0) * 100));
    const item: DentalTreatmentItem = {
      id: `trt-${Date.now()}`,
      toothNumber: activeTooth,
      procedure: newProc.trim(),
      valueCents: valCents,
      status: newProcStatus,
      date: new Date().toISOString().slice(0, 10),
    };
    setOdontogram({
      ...odontogram,
      treatments: [item, ...odontogram.treatments],
    });
    setNewProc('');
    setNewProcValueReais('');
  }

  async function handleSaveOdontogram() {
    if (!selectedPatientId || !odontogram) return;
    setSavingOdonto(true);
    setOdontoMsg('');
    try {
      const res = await authFetch(`/api/admin/patients/${selectedPatientId}/odontogram`, {
        method: 'PUT',
        body: JSON.stringify({
          teeth: odontogram.teeth,
          treatments: odontogram.treatments,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setOdontogram(data.odontogram);
        setOdontoMsg('Odontograma e orçamento salvos no histórico do paciente.');
        toast.success('Odontograma salvo', 'Alterações dentárias e orçamento atualizados.');
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error('Erro ao salvar odontograma', data.error || 'Tente novamente.');
      }
    } catch {
      toast.error('Falha de comunicação ao salvar odontograma');
    } finally {
      setSavingOdonto(false);
    }
  }

  async function handleIssueDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPatientId) return;
    setDocError('');
    setDocSuccess('');
    setIssuingDoc(true);
    try {
      const res = await authFetch('/api/admin/documents', {
        method: 'POST',
        body: JSON.stringify({
          patientId: selectedPatientId,
          type: docType,
          title: docTitle || docType,
          content: docContent,
          releasedToPatient,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDocError(data.error || 'Erro ao emitir documento.');
        toast.error('Erro ao emitir documento', data.error);
        return;
      }
      setDocuments((prev) => [data.document, ...prev]);
      setDocTitle('');
      setDocContent('');
      setDocSuccess(`Documento emitido com código verificável ${data.document.verificationCode}.`);
      toast.success('Documento emitido e assinado', `Código ${data.document.verificationCode}`);
    } catch {
      setDocError('Falha de comunicação ao emitir documento.');
      toast.error('Falha de comunicação ao emitir documento');
    } finally {
      setIssuingDoc(false);
    }
  }

  if (printableDoc && selectedPatient) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-10 max-w-3xl mx-auto">
        <div className="no-print flex items-center justify-between gap-3 pb-6 mb-6 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setPrintableDoc(null)}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Voltar aos Documentos
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Imprimir / Salvar em PDF
          </button>
        </div>

        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-display">
                {siteConfig?.tradeName || siteConfig?.clinicName || 'ClínicaPro'}
              </h2>
              {siteConfig?.legalName && (
                <p className="text-xs text-slate-600">
                  {siteConfig.legalName} {siteConfig.cnpj ? `· CNPJ ${siteConfig.cnpj}` : ''}
                </p>
              )}
              <p className="text-xs text-slate-500 mt-0.5">
                {siteConfig?.address || 'Av. Brigadeiro Luís Antônio, 2840 — Jardins, São Paulo'} ·{' '}
                {siteConfig?.phone || '(11) 3090-4420'}
              </p>
            </div>
            <div className="text-xs font-mono text-slate-600 sm:text-right tabular-nums">
              <p className="font-semibold text-slate-900">{printableDoc.verificationCode}</p>
              <p>{new Date(printableDoc.signedAt).toLocaleString('pt-BR')}</p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block">Paciente</span>
              <span className="font-semibold text-sm text-slate-900">{selectedPatient.fullName}</span>
            </div>
            <div>
              <span className="text-slate-500 block">CPF / Protocolo Individual</span>
              <span className="font-mono text-slate-800">
                {selectedPatient.cpf || 'Não informado'} · {selectedPatient.protocolCode || selectedPatient.id}
              </span>
            </div>
          </div>

          <div>
            <p className="text-xs font-mono uppercase text-[#0284C7]">{printableDoc.type}</p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">{printableDoc.title}</h3>
            <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-slate-800 bg-white border border-slate-200 rounded-lg p-5 leading-relaxed min-h-[180px]">
              {printableDoc.content}
            </pre>
          </div>

          <div className="pt-10 text-center space-y-6">
            <div className="w-72 mx-auto border-t border-slate-400 pt-2">
              <p className="text-sm font-semibold text-slate-900">{printableDoc.doctorName}</p>
              <p className="text-xs font-mono text-slate-600">
                {printableDoc.doctorRegister} · {printableDoc.doctorSpecialty}
              </p>
            </div>
            {siteConfig?.documentFooterText && (
              <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-3">
                {siteConfig.documentFooterText}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const totalBudgetCents = (odontogram?.treatments || []).reduce((s, t) => s + t.valueCents, 0);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 max-w-md">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Paciente Selecionado
          </label>
          <select
            value={selectedPatientId}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          >
            {patients.length === 0 ? (
              <option value="">Nenhum paciente cadastrado</option>
            ) : (
              patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} {p.protocolCode ? `(${p.protocolCode})` : ''}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('odontogram')}
            className={`px-4 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
              subView === 'odontogram'
                ? 'bg-[#0EA5E9] text-white border-[#0EA5E9]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Odontograma & Orçamentos
          </button>
          <button
            type="button"
            onClick={() => setSubView('documents')}
            className={`px-4 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
              subView === 'documents'
                ? 'bg-[#0EA5E9] text-white border-[#0EA5E9]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Receitas & Documentos PDF
          </button>
        </div>
      </div>

      {!selectedPatient ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center text-sm text-slate-500">
          Cadastre ou selecione um paciente na aba Pacientes para utilizar o Odontograma e a Emissão
          de Documentos.
        </div>
      ) : subView === 'odontogram' && odontogram ? (
        <div className="space-y-5">
          {odontoMsg && (
            <div className="p-3.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              <span>{odontoMsg}</span>
            </div>
          )}

          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Odontograma Digital FDI (32 Dentes)
                </h3>
                <p className="text-xs text-slate-500">
                  Selecione um dente abaixo para registrar condição clínica ou adicionar ao plano de
                  tratamento.
                </p>
              </div>
              <button
                type="button"
                disabled={savingOdonto}
                onClick={() => void handleSaveOdontogram()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                {savingOdonto ? 'Salvando...' : 'Salvar Odontograma'}
              </button>
            </div>

            {/* Arch Grid */}
            <div className="space-y-3 overflow-x-auto pb-2">
              <div className="min-w-[640px] grid grid-cols-16 gap-1.5">
                {[...UPPER_RIGHT, ...UPPER_LEFT].map((num) => {
                  const cond = odontogram.teeth[num]?.condition || 'higido';
                  const isSel = activeTooth === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleSelectTooth(num)}
                      className={`py-2.5 px-1 text-xs font-mono font-semibold border rounded-md transition-all ${
                        CONDITION_META[cond].badge
                      } ${isSel ? 'ring-2 ring-[#0EA5E9]' : ''}`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
              <div className="min-w-[640px] border-t border-dashed border-slate-300" />
              <div className="min-w-[640px] grid grid-cols-16 gap-1.5">
                {[...LOWER_RIGHT, ...LOWER_LEFT].map((num) => {
                  const cond = odontogram.teeth[num]?.condition || 'higido';
                  const isSel = activeTooth === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleSelectTooth(num)}
                      className={`py-2.5 px-1 text-xs font-mono font-semibold border rounded-md transition-all ${
                        CONDITION_META[cond].badge
                      } ${isSel ? 'ring-2 ring-[#0EA5E9]' : ''}`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Tooth Controls */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Dente Selecionado (FDI)
                </label>
                <p className="px-3 py-2 text-sm font-mono font-bold bg-white border border-slate-200 rounded-md">
                  Dente #{activeTooth}
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Condição Clínica
                </label>
                <select
                  value={toothCondition}
                  onChange={(e) => setToothCondition(e.target.value as ToothCondition)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {Object.entries(CONDITION_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Observação do Dente
                </label>
                <input
                  type="text"
                  value={toothNotes}
                  onChange={(e) => setToothNotes(e.target.value)}
                  placeholder="Ex: Face oclusal / sensibilidade"
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyTooth}
                className="px-4 py-2 text-xs font-medium text-[#0284C7] bg-sky-100 hover:bg-sky-200 rounded-lg transition-colors"
              >
                Aplicar ao Dente #{activeTooth}
              </button>
            </div>
          </div>

          {/* Treatment Plan & Budgets */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Plano de Tratamento & Orçamentos
              </h3>
              <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                Total Orçado: {formatBrl(totalBudgetCents)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-600 mb-1">
                  Procedimento (Dente #{activeTooth})
                </label>
                <input
                  type="text"
                  value={newProc}
                  onChange={(e) => setNewProc(e.target.value)}
                  placeholder="Ex: Restauração em resina composta"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Valor (R$)</label>
                <input
                  type="text"
                  value={newProcValueReais}
                  onChange={(e) => setNewProcValueReais(e.target.value)}
                  placeholder="350,00"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Status</label>
                <select
                  value={newProcStatus}
                  onChange={(e) =>
                    setNewProcStatus(e.target.value as DentalTreatmentItem['status'])
                  }
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="planejado">Planejado</option>
                  <option value="em_andamento">Em andamento</option>
                  <option value="concluido">Concluído</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddTreatment}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Incluir
              </button>
            </div>

            {odontogram.treatments.length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {odontogram.treatments.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        Dente #{t.toothNumber} · {t.procedure}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {t.date} · {formatBrl(t.valueCents)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={t.status}
                        onChange={(e) => {
                          const next = odontogram.treatments.map((item) =>
                            item.id === t.id
                              ? {
                                  ...item,
                                  status: e.target.value as DentalTreatmentItem['status'],
                                }
                              : item,
                          );
                          setOdontogram({ ...odontogram, treatments: next });
                        }}
                        className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="planejado">Planejado</option>
                        <option value="em_andamento">Em andamento</option>
                        <option value="concluido">Concluído</option>
                      </select>
                      <button
                        type="button"
                        aria-label="Remover procedimento"
                        onClick={() =>
                          setOdontogram({
                            ...odontogram,
                            treatments: odontogram.treatments.filter((item) => item.id !== t.id),
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleIssueDocument}
            className="lg:col-span-6 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
              Emitir Documento Clínico Oficial
            </h3>
            <p className="text-xs text-slate-500">
              Requer registro profissional (CRM ou CRO) validado no cadastro da equipe.
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tipo de Documento
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as ClinicalDocumentType)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título (opcional)
              </label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder={docType}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Conteúdo / Posologia / Texto Legal *
              </label>
              <textarea
                rows={6}
                required
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Descreva medicamentos, dosagem, dias de afastamento, solicitação ou orientações..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={releasedToPatient}
                onChange={(e) => setReleasedToPatient(e.target.checked)}
                className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
              />
              Disponibilizar automaticamente no Portal Individual do Paciente
            </label>

            {docError && (
              <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {docError}
              </div>
            )}
            {docSuccess && (
              <div className="p-3 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
                {docSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={issuingDoc}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
            >
              {issuingDoc ? 'Assinando documento...' : 'Assinar e Emitir Documento'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
              Documentos Emitidos ({documents.length})
            </h3>
            {documents.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                <FileText className="w-7 h-7 text-slate-300 mx-auto mb-2" aria-hidden="true" />
                Nenhum documento emitido para este paciente ainda.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {documents.map((d) => (
                  <div key={d.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-mono text-[11px] text-[#0284C7]">{d.verificationCode}</p>
                      <p className="font-semibold text-slate-900 mt-0.5">{d.title}</p>
                      <p className="text-slate-500">
                        {d.type} · {new Date(d.signedAt).toLocaleDateString('pt-BR')} ·{' '}
                        {d.releasedToPatient ? 'Liberado no Portal' : 'Uso Interno'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPrintableDoc(d)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      Imprimir / PDF
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
