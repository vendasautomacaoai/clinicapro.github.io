import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import type { Appointment, MedicalRecord, Patient, PublicSiteConfig, VitalSigns } from '../types.ts';
import { type AppliedSoapDraft, ClinicalAiPanel } from './ClinicalAiPanel.tsx';

interface MedicalRecordWorkspaceProps {
  patients: Patient[];
  siteConfig?: PublicSiteConfig | null;
  initialPatientId?: string;
  initialAppointmentId?: string;
  onRecordSaved: () => void;
  onOpenOdontoDocs?: (patientId: string) => void;
}

function calcAge(birthDate: string): string {
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return '—';
  const today = new Date();
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return `${age} anos`;
}

function calcBmi(weightKg?: number, heightCm?: number): string {
  if (!weightKg || !heightCm || heightCm <= 0) return '—';
  const hMeters = heightCm / 100;
  return (weightKg / (hMeters * hMeters)).toFixed(1);
}

function formatDateTimePtBR(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MedicalRecordWorkspace({
  patients,
  siteConfig,
  initialPatientId,
  initialAppointmentId,
  onRecordSaved,
  onOpenOdontoDocs,
}: MedicalRecordWorkspaceProps) {
  const { authFetch, user } = useAuth();
  const toast = useToast();
  const [patientQuery, setPatientQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(
    initialPatientId || patients[0]?.id || '',
  );
  const [patientDetail, setPatientDetail] = useState<Patient | null>(null);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [patientAppointments, setPatientAppointments] = useState<Appointment[]>([]);
  const [loadingEhr, setLoadingEhr] = useState(false);
  const [ehrError, setEhrError] = useState('');

  // Form state for new/draft evolution
  const [showNewForm, setShowNewForm] = useState(Boolean(initialAppointmentId));
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [hpi, setHpi] = useState('');
  const [personalHistory, setPersonalHistory] = useState('');
  const [familyHistory, setFamilyHistory] = useState('');
  const [physicalExam, setPhysicalExam] = useState('');
  const [dentalExam, setDentalExam] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [icd10Code, setIcd10Code] = useState('');
  const [carePlan, setCarePlan] = useState('');
  const [prescription, setPrescription] = useState('');
  const [examRequests, setExamRequests] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [soapDraft, setSoapDraft] = useState<AppliedSoapDraft['soap'] | undefined>(undefined);
  const [vitals, setVitals] = useState<{
    bpSystolic: string;
    bpDiastolic: string;
    heartRate: string;
    tempC: string;
    weightKg: string;
    heightCm: string;
    spo2: string;
  }>({
    bpSystolic: '',
    bpDiastolic: '',
    heartRate: '',
    tempC: '',
    weightKg: '',
    heightCm: '',
    spo2: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [printableRecord, setPrintableRecord] = useState<MedicalRecord | null>(null);

  // Immutable Addendum state for finalized records
  const [addendumTarget, setAddendumTarget] = useState<MedicalRecord | null>(null);
  const [addendumContent, setAddendumContent] = useState('');

  useEffect(() => {
    if (initialPatientId) {
      setSelectedPatientId(initialPatientId);
    }
  }, [initialPatientId]);

  useEffect(() => {
    if (initialAppointmentId) {
      setShowNewForm(true);
    }
  }, [initialAppointmentId]);

  useEffect(() => {
    if (!selectedPatientId) return;
    let active = true;
    async function loadPatientRecords() {
      setLoadingEhr(true);
      setEhrError('');
      try {
        const res = await authFetch(`/api/admin/patients/${selectedPatientId}/records`);
        const data = await res.json();
        if (!res.ok) {
          if (active) setEhrError(data.error || 'Erro ao carregar prontuário.');
          return;
        }
        if (active) {
          setPatientDetail(data.patient);
          setRecords(data.records || []);
          setPatientAppointments(data.appointments || []);
        }
      } catch {
        if (active) setEhrError('Falha ao conectar ao servidor.');
      } finally {
        if (active) setLoadingEhr(false);
      }
    }
    void loadPatientRecords();
    return () => {
      active = false;
    };
  }, [selectedPatientId, authFetch]);

  function resetForm() {
    setEditingDraftId(null);
    setChiefComplaint('');
    setHpi('');
    setPersonalHistory('');
    setFamilyHistory('');
    setPhysicalExam('');
    setDentalExam('');
    setDiagnosis('');
    setIcd10Code('');
    setCarePlan('');
    setPrescription('');
    setExamRequests('');
    setClinicalNotes('');
    setSoapDraft(undefined);
    setVitals({
      bpSystolic: '',
      bpDiastolic: '',
      heartRate: '',
      tempC: '',
      weightKg: '',
      heightCm: '',
      spo2: '',
    });
  }

  function handleApplyAiDraft(draft: Partial<AppliedSoapDraft>) {
    if (draft.chiefComplaint) setChiefComplaint(draft.chiefComplaint);
    if (draft.hpi) setHpi(draft.hpi);
    if (draft.physicalExam) setPhysicalExam(draft.physicalExam);
    if (draft.diagnosis) setDiagnosis(draft.diagnosis);
    if (draft.carePlan) setCarePlan(draft.carePlan);
    if (draft.clinicalNotes) setClinicalNotes(draft.clinicalNotes);
    if (draft.soap) setSoapDraft(draft.soap);
    setShowNewForm(true);
    setSaveMessage('Rascunho assistido pela IA carregado para revisão do profissional.');
  }

  function handleStartAction(rec: MedicalRecord) {
    const isFinalized = (rec.status || 'finalizado') === 'finalizado';
    if (isFinalized) {
      setAddendumTarget(rec);
      setAddendumContent('');
      setEhrError('');
      return;
    }
    setEditingDraftId(rec.id);
    setChiefComplaint(rec.chiefComplaint);
    setHpi(rec.hpi);
    setPersonalHistory(rec.personalHistory || '');
    setFamilyHistory(rec.familyHistory || '');
    setPhysicalExam(rec.physicalExam);
    setDentalExam(rec.dentalExam || '');
    setDiagnosis(rec.diagnosis);
    setIcd10Code(rec.icd10Code);
    setCarePlan(rec.carePlan || '');
    setPrescription(rec.prescription);
    setExamRequests(rec.examRequests);
    setClinicalNotes(rec.clinicalNotes);
    setSoapDraft(rec.soap);
    setVitals({
      bpSystolic: rec.vitals.bpSystolic?.toString() || '',
      bpDiastolic: rec.vitals.bpDiastolic?.toString() || '',
      heartRate: rec.vitals.heartRate?.toString() || '',
      tempC: rec.vitals.tempC?.toString() || '',
      weightKg: rec.vitals.weightKg?.toString() || '',
      heightCm: rec.vitals.heightCm?.toString() || '',
      spo2: rec.vitals.spo2?.toString() || '',
    });
    setShowNewForm(true);
  }

  async function saveRecordWithStatus(targetStatus: 'rascunho' | 'finalizado') {
    if (!selectedPatientId) return;
    setEhrError('');
    setSaveMessage('');
    setSaving(true);

    const vitalsPayload: VitalSigns = {
      bpSystolic: vitals.bpSystolic ? Number(vitals.bpSystolic) : undefined,
      bpDiastolic: vitals.bpDiastolic ? Number(vitals.bpDiastolic) : undefined,
      heartRate: vitals.heartRate ? Number(vitals.heartRate) : undefined,
      tempC: vitals.tempC ? Number(vitals.tempC) : undefined,
      weightKg: vitals.weightKg ? Number(vitals.weightKg) : undefined,
      heightCm: vitals.heightCm ? Number(vitals.heightCm) : undefined,
      spo2: vitals.spo2 ? Number(vitals.spo2) : undefined,
    };

    try {
      const endpoint = editingDraftId
        ? `/api/admin/records/${editingDraftId}`
        : '/api/admin/records';
      const method = editingDraftId ? 'PUT' : 'POST';

      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify({
          patientId: selectedPatientId,
          appointmentId: !editingDraftId ? initialAppointmentId : undefined,
          status: targetStatus,
          chiefComplaint,
          hpi,
          personalHistory,
          familyHistory,
          physicalExam,
          dentalExam,
          diagnosis,
          icd10Code,
          carePlan,
          prescription,
          examRequests,
          clinicalNotes,
          soap: soapDraft,
          vitals: vitalsPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setEhrError(data.error || 'Erro ao salvar prontuário.');
        toast.error('Erro ao salvar prontuário', data.error);
        return;
      }

      if (editingDraftId) {
        setRecords((prev) => prev.map((r) => (r.id === editingDraftId ? data.record : r)));
        const msg =
          targetStatus === 'finalizado'
            ? 'Rascunho assinado e finalizado com sucesso.'
            : 'Rascunho atualizado com sucesso.';
        setSaveMessage(msg);
        toast.success('Prontuário salvo', msg);
      } else {
        setRecords((prev) => [data.record, ...prev]);
        const msg =
          targetStatus === 'finalizado'
            ? 'Evolução clínica assinada e registrada no histórico.'
            : 'Rascunho de prontuário salvo para continuação.';
        setSaveMessage(msg);
        toast.success(
          targetStatus === 'finalizado' ? 'Prontuário assinado e salvo' : 'Rascunho salvo',
          msg,
        );
      }
      resetForm();
      setShowNewForm(false);
      onRecordSaved();
    } catch {
      setEhrError('Erro de comunicação ao salvar prontuário.');
      toast.error('Erro de comunicação ao salvar prontuário');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitAddendum(e: React.FormEvent) {
    e.preventDefault();
    if (!addendumTarget) return;
    setEhrError('');
    setSaving(true);
    try {
      const res = await authFetch(`/api/admin/records/${addendumTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ addendumContent }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEhrError(data.error || 'Erro ao registrar aditamento.');
        toast.error('Erro ao registrar aditamento', data.error);
        return;
      }
      setRecords((prev) => prev.map((r) => (r.id === addendumTarget.id ? data.record : r)));
      setAddendumTarget(null);
      setAddendumContent('');
      setSaveMessage('Aditamento auditável registrado preservando o prontuário original.');
      toast.success('Aditamento clínico registrado', 'O registro original foi preservado.');
      onRecordSaved();
    } catch {
      setEhrError('Erro ao salvar aditamento.');
      toast.error('Erro ao salvar aditamento');
    } finally {
      setSaving(false);
    }
  }

  const filteredPatients = patients.filter(
    (p) =>
      p.fullName.toLowerCase().includes(patientQuery.toLowerCase()) ||
      p.cpf.includes(patientQuery) ||
      p.phone.includes(patientQuery),
  );

  const liveBmi = calcBmi(
    vitals.weightKg ? Number(vitals.weightKg) : undefined,
    vitals.heightCm ? Number(vitals.heightCm) : undefined,
  );

  if (printableRecord && patientDetail) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-10 max-w-3xl mx-auto">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-6 mb-6 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setPrintableRecord(null)}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Voltar ao Prontuário
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Imprimir Receituário / Guia
          </button>
        </div>

        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-display">
                {siteConfig?.tradeName || siteConfig?.clinicName || 'ClínicaPro'}
              </h2>
              <p className="text-xs text-slate-500">
                {siteConfig?.address || 'Av. Brigadeiro Luís Antônio, 2840 — Jardins, São Paulo'} ·{' '}
                {siteConfig?.phone || '(11) 3090-4420'}
              </p>
            </div>
            <div className="text-xs text-slate-600 sm:text-right font-mono tabular-nums">
              <p>Documento Clínico · {printableRecord.id}</p>
              <p>{formatDateTimePtBR(printableRecord.signedAt)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div>
              <span className="text-xs text-slate-500 block">Paciente</span>
              <span className="font-semibold text-slate-900">{patientDetail.fullName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">CPF / Nascimento</span>
              <span className="font-mono text-slate-800 tabular-nums">
                {patientDetail.cpf || 'Não informado'} · {patientDetail.birthDate}
              </span>
            </div>
          </div>

          {printableRecord.prescription && (
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Prescrição Médica</h3>
              <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 bg-white border border-slate-200 rounded-lg p-4 leading-relaxed">
                {printableRecord.prescription}
              </pre>
            </div>
          )}

          {printableRecord.examRequests && (
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Solicitação de Exames</h3>
              <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 bg-white border border-slate-200 rounded-lg p-4 leading-relaxed">
                {printableRecord.examRequests}
              </pre>
            </div>
          )}

          <div className="pt-10 text-center">
            <div className="w-64 mx-auto border-t border-slate-400 pt-2">
              <p className="text-sm font-semibold text-slate-900">
                {printableRecord.doctorNameSnapshot}
              </p>
              <p className="text-xs font-mono text-slate-600">
                {printableRecord.doctorCrmSnapshot}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Patient Selector */}
      <aside className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Pacientes</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {filteredPatients.length} registros
          </span>
        </div>

        <div className="relative mb-3">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={patientQuery}
            onChange={(e) => setPatientQuery(e.target.value)}
            placeholder="Buscar nome ou CPF..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-[#0EA5E9]"
          />
        </div>

        <div className="divide-y divide-slate-100 max-h-[340px] lg:max-h-[620px] overflow-y-auto">
          {filteredPatients.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">Nenhum paciente encontrado.</p>
          ) : (
            filteredPatients.map((pat) => {
              const selected = pat.id === selectedPatientId;
              return (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => {
                    setSelectedPatientId(pat.id);
                    setShowNewForm(false);
                    setSaveMessage('');
                  }}
                  className={`w-full text-left px-3 py-3 transition-colors rounded-lg ${
                    selected ? 'bg-sky-50 text-sky-950' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <p className="text-sm font-medium truncate">{pat.fullName}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5 truncate">
                    {calcAge(pat.birthDate)} · {pat.insurance}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Column: EHR & History */}
      <div className="lg:col-span-8 space-y-6">
        {loadingEhr ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-4 animate-pulse">
            <div className="h-6 bg-slate-100 rounded w-1/3" />
            <div className="h-20 bg-slate-100 rounded" />
            <div className="h-40 bg-slate-100 rounded" />
          </div>
        ) : !patientDetail ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center text-sm text-slate-500">
            Selecione um paciente ao lado para abrir o prontuário eletrônico e histórico clínico.
          </div>
        ) : (
          <>
            {/* Patient Clinical Header */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    Prontuário #{patientDetail.id} · Tipo Sanguíneo: {patientDetail.bloodType}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">
                    {patientDetail.fullName}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                    {calcAge(patientDetail.birthDate)} · CPF: {patientDetail.cpf || 'Não informado'} ·{' '}
                    {patientDetail.insurance}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start">
                  {onOpenOdontoDocs && (
                    <button
                      type="button"
                      onClick={() => onOpenOdontoDocs(patientDetail.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      Odontograma & PDFs
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (showNewForm) {
                        resetForm();
                        setShowNewForm(false);
                      } else {
                        resetForm();
                        setShowNewForm(true);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    {showNewForm ? 'Cancelar Evolução' : 'Nova Evolução Clínica'}
                  </button>
                </div>
              </div>

              {/* Allergies & Chronic Conditions Warning */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    patientDetail.allergies.length > 0
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold mb-1">
                    {patientDetail.allergies.length > 0 ? (
                      <AlertTriangle className="w-4 h-4 text-red-700" aria-hidden="true" />
                    ) : (
                      <UserCheck className="w-4 h-4 text-slate-500" aria-hidden="true" />
                    )}
                    <span>Alergias Conhecidas</span>
                  </div>
                  <p>
                    {patientDetail.allergies.length > 0
                      ? patientDetail.allergies.join(', ')
                      : 'Nenhuma alergia medicamentosa relatada.'}
                  </p>
                </div>

                <div className="p-3 rounded-lg border bg-slate-50 border-slate-200 text-xs text-slate-700">
                  <div className="flex items-center gap-1.5 font-semibold mb-1 text-slate-900">
                    <ShieldAlert className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>Condições Crônicas</span>
                  </div>
                  <p>
                    {patientDetail.chronicConditions.length > 0
                      ? patientDetail.chronicConditions.join(', ')
                      : 'Sem comorbidades crônicas registradas.'}
                  </p>
                </div>
              </div>
            </div>

            {ehrError && (
              <div
                role="alert"
                className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
              >
                {ehrError}
              </div>
            )}

            {saveMessage && (
              <div className="p-3.5 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
                {saveMessage}
              </div>
            )}

            {/* Clinical AI Panel */}
            <ClinicalAiPanel
              patientId={patientDetail.id}
              patientName={patientDetail.fullName}
              onApplyDraft={handleApplyAiDraft}
            />

            {/* Addendum Form for Finalized Record */}
            {addendumTarget && (
              <form
                onSubmit={handleSubmitAddendum}
                className="bg-white border border-amber-300 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Registrar Aditamento Auditável · {addendumTarget.diagnosis}
                    </h3>
                    <p className="text-xs text-slate-500">
                      O prontuário original assinado em {formatDateTimePtBR(addendumTarget.signedAt)} permanece preservado na íntegra.
                    </p>
                  </div>
                </div>
                <textarea
                  rows={3}
                  required
                  value={addendumContent}
                  onChange={(e) => setAddendumContent(e.target.value)}
                  placeholder="Descreva o aditamento clínico, revisão de conduta ou nova observação..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddendumTarget(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                  >
                    {saving ? 'Registrando...' : 'Assinar Aditamento'}
                  </button>
                </div>
              </form>
            )}

            {/* New/Draft Evolution Form */}
            {showNewForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveRecordWithStatus('finalizado');
                }}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h3 className="text-base font-semibold text-slate-900">
                    {editingDraftId
                      ? 'Continuar / Finalizar Rascunho (PEP)'
                      : 'Registrar Evolução Clínica (PEP)'}
                  </h3>
                  <span className="text-xs font-mono text-slate-500">
                    {user?.name} · {user?.crm || 'Diretoria'}
                  </span>
                </div>

                {/* Vitals Row */}
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Sinais Vitais & Antropometria
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">PAS (mmHg)</label>
                      <input
                        type="number"
                        value={vitals.bpSystolic}
                        onChange={(e) => setVitals({ ...vitals, bpSystolic: e.target.value })}
                        placeholder="120"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">PAD (mmHg)</label>
                      <input
                        type="number"
                        value={vitals.bpDiastolic}
                        onChange={(e) => setVitals({ ...vitals, bpDiastolic: e.target.value })}
                        placeholder="80"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">FC (bpm)</label>
                      <input
                        type="number"
                        value={vitals.heartRate}
                        onChange={(e) => setVitals({ ...vitals, heartRate: e.target.value })}
                        placeholder="72"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Temp (°C)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={vitals.tempC}
                        onChange={(e) => setVitals({ ...vitals, tempC: e.target.value })}
                        placeholder="36.5"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">SpO₂ (%)</label>
                      <input
                        type="number"
                        value={vitals.spo2}
                        onChange={(e) => setVitals({ ...vitals, spo2: e.target.value })}
                        placeholder="98"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Peso (kg)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={vitals.weightKg}
                        onChange={(e) => setVitals({ ...vitals, weightKg: e.target.value })}
                        placeholder="70.0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Altura (cm) · IMC {liveBmi}
                      </label>
                      <input
                        type="number"
                        value={vitals.heightCm}
                        onChange={(e) => setVitals({ ...vitals, heightCm: e.target.value })}
                        placeholder="170"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Queixa Principal e Duração *
                    </label>
                    <input
                      type="text"
                      required
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      placeholder="Ex: Dor torácica atípica aos esforços moderados há 5 dias"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Código CID-10
                    </label>
                    <input
                      type="text"
                      value={icd10Code}
                      onChange={(e) => setIcd10Code(e.target.value)}
                      placeholder="Ex: I10"
                      className="w-full px-3.5 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    História da Doença Atual (Anamnese)
                  </label>
                  <textarea
                    rows={3}
                    value={hpi}
                    onChange={(e) => setHpi(e.target.value)}
                    placeholder="Relato detalhado da evolução dos sintomas, fatores de melhora/piora, medicações em uso..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Antecedentes Pessoais
                    </label>
                    <textarea
                      rows={2}
                      value={personalHistory}
                      onChange={(e) => setPersonalHistory(e.target.value)}
                      placeholder="Cirurgias prévias, hábitos, comorbidades..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Histórico Familiar
                    </label>
                    <textarea
                      rows={2}
                      value={familyHistory}
                      onChange={(e) => setFamilyHistory(e.target.value)}
                      placeholder="Histórico familiar relevante..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Exame Físico Objetivo
                    </label>
                    <textarea
                      rows={2}
                      value={physicalExam}
                      onChange={(e) => setPhysicalExam(e.target.value)}
                      placeholder="Ausculta cardiopulmonar, abdome, exame dermatológico, etc."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Exame Clínico Odontológico
                    </label>
                    <textarea
                      rows={2}
                      value={dentalExam}
                      onChange={(e) => setDentalExam(e.target.value)}
                      placeholder="Mucosas, oclusão, tecidos periodontais, achados dentais..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Hipótese Diagnóstica / Avaliação *
                  </label>
                  <input
                    type="text"
                    required
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="Ex: Hipertensão arterial sistêmica estágio 1"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Plano Terapêutico & Conduta
                  </label>
                  <textarea
                    rows={2}
                    value={carePlan}
                    onChange={(e) => setCarePlan(e.target.value)}
                    placeholder="Plano de cuidado, metas clínicas e acompanhamento..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Prescrição & Conduta
                    </label>
                    <textarea
                      rows={3}
                      value={prescription}
                      onChange={(e) => setPrescription(e.target.value)}
                      placeholder="Posologia, orientações não farmacológicas..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Exames Solicitados
                    </label>
                    <textarea
                      rows={3}
                      value={examRequests}
                      onChange={(e) => setExamRequests(e.target.value)}
                      placeholder="Hemograma, glicemia, ECG, ultrassonografia..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Observações Internas / Seguimento
                  </label>
                  <textarea
                    rows={2}
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    placeholder="Plano de retorno e recomendações adicionais..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setShowNewForm(false);
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveRecordWithStatus('rascunho')}
                    className="px-4 py-2 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg disabled:opacity-60 transition-colors"
                  >
                    Salvar Rascunho
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
                  >
                    {saving ? 'Assinando registro...' : 'Assinar e Finalizar'}
                  </button>
                </div>
              </form>
            )}

            {/* Chronological Medical History */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Histórico Clínico Cronológico ({records.length})
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {patientAppointments.length} consultas registradas
                </span>
              </div>

              {records.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" aria-hidden="true" />
                  <p className="text-sm font-medium text-slate-900">
                    Nenhuma evolução clínica registrada ainda
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Clique em "Nova Evolução Clínica" para iniciar o prontuário deste paciente.
                  </p>
                </div>
              ) : (
                records.map((rec) => (
                  <article
                    key={rec.id}
                    className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-mono text-slate-500 tabular-nums">
                            {formatDateTimePtBR(rec.signedAt)} · {rec.doctorNameSnapshot} ·{' '}
                            {rec.doctorCrmSnapshot}
                          </p>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                              rec.status === 'rascunho'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {rec.status === 'rascunho' ? 'Rascunho' : 'Assinado & Finalizado'}
                          </span>
                        </div>
                        <h4 className="mt-1 text-base font-semibold text-slate-900">
                          {rec.diagnosis}{' '}
                          {rec.icd10Code && (
                            <span className="font-mono text-xs text-[#0284C7] ml-1">
                              CID-10: {rec.icd10Code}
                            </span>
                          )}
                        </h4>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {(rec.prescription || rec.examRequests) && (
                          <button
                            type="button"
                            onClick={() => setPrintableRecord(rec)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            Imprimir
                          </button>
                        )}
                        {(user?.role === 'developer' ||
                          user?.role === 'owner' ||
                          rec.doctorId === user?.id) && (
                          <button
                            type="button"
                            onClick={() => handleStartAction(rec)}
                            className="px-3 py-1.5 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors"
                          >
                            {rec.status === 'rascunho' ? 'Editar Rascunho' : 'Aditar'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Vitals Strip */}
                    {(rec.vitals.bpSystolic ||
                      rec.vitals.heartRate ||
                      rec.vitals.tempC ||
                      rec.vitals.weightKg ||
                      rec.vitals.spo2) && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono tabular-nums">
                        <div>
                          <span className="text-slate-500 block text-[11px]">PA</span>
                          <span className="font-semibold text-slate-900">
                            {rec.vitals.bpSystolic && rec.vitals.bpDiastolic
                              ? `${rec.vitals.bpSystolic}/${rec.vitals.bpDiastolic} mmHg`
                              : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">FC</span>
                          <span className="font-semibold text-slate-900">
                            {rec.vitals.heartRate ? `${rec.vitals.heartRate} bpm` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">Temp</span>
                          <span className="font-semibold text-slate-900">
                            {rec.vitals.tempC ? `${rec.vitals.tempC} °C` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">SpO₂</span>
                          <span className="font-semibold text-slate-900">
                            {rec.vitals.spo2 ? `${rec.vitals.spo2}%` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">Peso</span>
                          <span className="font-semibold text-slate-900">
                            {rec.vitals.weightKg ? `${rec.vitals.weightKg} kg` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">IMC</span>
                          <span className="font-semibold text-slate-900">
                            {calcBmi(rec.vitals.weightKg, rec.vitals.heightCm)}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-xs font-semibold text-slate-700">Queixa Principal</p>
                        <p className="mt-1 text-slate-800">{rec.chiefComplaint}</p>
                        {rec.hpi && (
                          <>
                            <p className="mt-3 text-xs font-semibold text-slate-700">Anamnese</p>
                            <p className="mt-1 text-slate-700 leading-relaxed">{rec.hpi}</p>
                          </>
                        )}
                        {rec.physicalExam && (
                          <>
                            <p className="mt-3 text-xs font-semibold text-slate-700">
                              Exame Físico
                            </p>
                            <p className="mt-1 text-slate-700 leading-relaxed">
                              {rec.physicalExam}
                            </p>
                          </>
                        )}
                        {rec.dentalExam && (
                          <>
                            <p className="mt-3 text-xs font-semibold text-slate-700">
                              Exame Odontológico
                            </p>
                            <p className="mt-1 text-slate-700 leading-relaxed">{rec.dentalExam}</p>
                          </>
                        )}
                        {rec.carePlan && (
                          <>
                            <p className="mt-3 text-xs font-semibold text-slate-700">
                              Plano Terapêutico
                            </p>
                            <p className="mt-1 text-slate-700 leading-relaxed">{rec.carePlan}</p>
                          </>
                        )}
                      </div>

                      <div className="space-y-3">
                        {rec.prescription && (
                          <div>
                            <p className="text-xs font-semibold text-slate-700">
                              Prescrição & Conduta
                            </p>
                            <pre className="mt-1 whitespace-pre-wrap font-sans text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-3">
                              {rec.prescription}
                            </pre>
                          </div>
                        )}
                        {rec.examRequests && (
                          <div>
                            <p className="text-xs font-semibold text-slate-700">
                              Exames Solicitados
                            </p>
                            <p className="mt-1 text-slate-700">{rec.examRequests}</p>
                          </div>
                        )}
                        {rec.clinicalNotes && (
                          <div>
                            <p className="text-xs font-semibold text-slate-700">Observações</p>
                            <p className="mt-1 text-slate-600">{rec.clinicalNotes}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {rec.soap && (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div>
                          <span className="font-semibold text-slate-800">S — Subjetivo:</span>{' '}
                          <span className="text-slate-600">{rec.soap.subjective}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">O — Objetivo:</span>{' '}
                          <span className="text-slate-600">{rec.soap.objective}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">A — Avaliação:</span>{' '}
                          <span className="text-slate-600">{rec.soap.assessment}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">P — Plano:</span>{' '}
                          <span className="text-slate-600">{rec.soap.plan}</span>
                        </div>
                      </div>
                    )}

                    {rec.addendums && rec.addendums.length > 0 && (
                      <div className="border-t border-slate-100 pt-3 space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Aditamentos Auditados ({rec.addendums.length})
                        </p>
                        {rec.addendums.map((add) => (
                          <div
                            key={add.id}
                            className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg text-xs"
                          >
                            <p className="font-mono text-[11px] text-amber-900">
                              {formatDateTimePtBR(add.createdAt)} · {add.authorName} ({add.authorCrm})
                            </p>
                            <p className="text-slate-800 mt-1">{add.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
