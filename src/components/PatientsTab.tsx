import React, { useState } from 'react';
import { Download, FileText, Paperclip, Plus, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import type { Patient, PatientAttachment } from '../types.ts';

function resolvePatientLgpdStatus(pat: Patient): 'ativo' | 'pendente' | 'revogado' {
  if (pat.lgpdConsentStatus) return pat.lgpdConsentStatus;
  return pat.consentAcceptedAt ? 'ativo' : 'pendente';
}

const LGPD_BADGE_MAP: Record<
  'ativo' | 'pendente' | 'revogado',
  { label: string; className: string }
> = {
  ativo: { label: 'LGPD Ativo', className: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  pendente: { label: 'LGPD Pendente', className: 'text-amber-800 bg-amber-50 border-amber-200' },
  revogado: { label: 'LGPD Revogado', className: 'text-red-800 bg-red-50 border-red-200' },
};

interface PatientsTabProps {
  patients: Patient[];
  onRefresh: () => void;
  onOpenEhr: (patientId: string) => void;
}

export function PatientsTab({ patients, onRefresh, onOpenEhr }: PatientsTabProps) {
  const { authFetch, user } = useAuth();
  const toast = useToast();
  const canAccessClinical =
    user?.role === 'doctor' ||
    user?.role === 'dentist' ||
    user?.role === 'health_pro' ||
    user?.role === 'owner' ||
    user?.role === 'developer';

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState('');

  const [fullName, setFullName] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<'Feminino' | 'Masculino' | 'Outro' | 'Não informado'>('Não informado');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [legalGuardian, setLegalGuardian] = useState('');
  const [insurance, setInsurance] = useState('Particular');
  const [cardNumber, setCardNumber] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [notes, setNotes] = useState('');
  const [bloodType, setBloodType] = useState('Não informado');
  const [allergiesText, setAllergiesText] = useState('');
  const [medicationsInUseText, setMedicationsInUseText] = useState('');
  const [chronicText, setChronicText] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [dentalHistory, setDentalHistory] = useState('');
  const [attachments, setAttachments] = useState<PatientAttachment[]>([]);
  const [attachCategory, setAttachCategory] = useState<'Exame' | 'Documento' | 'Fotografia' | 'PDF'>('Exame');
  const [uploadingAttach, setUploadingAttach] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lgpdConsentAccepted, setLgpdConsentAccepted] = useState(false);
  const [lgpdSensitiveHealthConsent, setLgpdSensitiveHealthConsent] = useState(true);
  const [lgpdCommunicationsConsent, setLgpdCommunicationsConsent] = useState(false);
  const [quickConsentId, setQuickConsentId] = useState<string | null>(null);

  function openNewModal() {
    setEditingPatient(null);
    setFullName('');
    setCpf('');
    setRg('');
    setBirthDate('');
    setSex('Não informado');
    setPhone('');
    setWhatsapp('');
    setEmail('');
    setAddress('');
    setLegalGuardian('');
    setInsurance('Particular');
    setCardNumber('');
    setEmergencyContact('');
    setNotes('');
    setBloodType('Não informado');
    setAllergiesText('');
    setMedicationsInUseText('');
    setChronicText('');
    setMedicalHistory('');
    setDentalHistory('');
    setAttachments([]);
    setLgpdConsentAccepted(false);
    setLgpdSensitiveHealthConsent(true);
    setLgpdCommunicationsConsent(false);
    setError('');
    setModalOpen(true);
  }

  function openEditModal(pat: Patient) {
    setEditingPatient(pat);
    setFullName(pat.fullName);
    setCpf(pat.cpf);
    setRg(pat.rg || '');
    setBirthDate(pat.birthDate);
    setSex(pat.sex || 'Não informado');
    setPhone(pat.phone);
    setWhatsapp(pat.whatsapp || '');
    setEmail(pat.email);
    setAddress(pat.address);
    setLegalGuardian(pat.legalGuardian || '');
    setInsurance(pat.insurance);
    setCardNumber(pat.cardNumber || '');
    setEmergencyContact(pat.emergencyContact);
    setNotes(pat.notes || '');
    setBloodType(pat.bloodType);
    setAllergiesText(pat.allergies.join(', '));
    setMedicationsInUseText((pat.medicationsInUse || []).join(', '));
    setChronicText(pat.chronicConditions.join(', '));
    setMedicalHistory(pat.medicalHistory || '');
    setDentalHistory(pat.dentalHistory || '');
    setAttachments(pat.attachments || []);
    const active = resolvePatientLgpdStatus(pat) === 'ativo';
    setLgpdConsentAccepted(active);
    setLgpdSensitiveHealthConsent(pat.lgpdSensitiveHealthConsent ?? true);
    setLgpdCommunicationsConsent(pat.lgpdCommunicationsConsent ?? false);
    setError('');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        fullName,
        cpf,
        rg,
        birthDate,
        sex,
        phone,
        whatsapp,
        email,
        address,
        legalGuardian,
        insurance,
        cardNumber,
        emergencyContact,
        notes,
        lgpdConsentAccepted,
        lgpdSensitiveHealthConsent,
        lgpdCommunicationsConsent,
      };
      if (canAccessClinical) {
        payload.bloodType = bloodType;
        payload.allergies = allergiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        payload.medicationsInUse = medicationsInUseText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        payload.chronicConditions = chronicText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        payload.medicalHistory = medicalHistory;
        payload.dentalHistory = dentalHistory;
      }

      const url = editingPatient
        ? `/api/admin/patients/${editingPatient.id}`
        : '/api/admin/patients';
      const method = editingPatient ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao salvar paciente.');
        toast.error('Erro ao salvar paciente', data.error);
        return;
      }
      setModalOpen(false);
      toast.success(
        editingPatient ? 'Cadastro do paciente atualizado' : 'Paciente cadastrado com sucesso',
        fullName,
      );
      onRefresh();
    } catch {
      setError('Falha ao conectar ao servidor.');
      toast.error('Falha ao conectar ao servidor');
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadAttachment(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editingPatient) return;
    setError('');
    setUploadingAttach(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('Falha ao ler o arquivo.'));
        reader.readAsDataURL(file);
      });
      const res = await authFetch(`/api/admin/patients/${editingPatient.id}/attachments`, {
        method: 'POST',
        body: JSON.stringify({
          name: file.name,
          category: attachCategory,
          mimeType: file.type || 'application/octet-stream',
          dataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao enviar anexo.');
        toast.error('Erro ao enviar anexo', data.error);
        return;
      }
      setAttachments((prev) => [data.attachment, ...prev]);
      toast.success('Arquivo anexado ao prontuário', file.name);
      onRefresh();
    } catch {
      setError('Não foi possível anexar o arquivo selecionado.');
      toast.error('Não foi possível anexar o arquivo');
    } finally {
      setUploadingAttach(false);
      e.target.value = '';
    }
  }

  async function handleQuickConsent(patientId: string) {
    setDeleteError('');
    setQuickConsentId(patientId);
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
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || 'Erro ao registrar consentimento LGPD.');
        toast.error('Erro ao registrar consentimento LGPD', data.error);
        return;
      }
      toast.success('Consentimento LGPD registrado', 'Termo auditado com sucesso.');
      onRefresh();
    } catch {
      setDeleteError('Falha ao conectar ao servidor.');
      toast.error('Falha ao conectar ao servidor');
    } finally {
      setQuickConsentId(null);
    }
  }

  async function handleDeletePatient(patientId: string) {
    setDeleteError('');
    try {
      const res = await authFetch(`/api/admin/patients/${patientId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || 'Erro ao excluir paciente.');
        toast.error('Erro ao excluir paciente', data.error);
        return;
      }
      setConfirmDeleteId(null);
      toast.info('Cadastro de paciente removido');
      onRefresh();
    } catch {
      setDeleteError('Falha ao conectar ao servidor.');
      toast.error('Falha ao conectar ao servidor');
    }
  }

  const filtered = patients.filter(
    (p) =>
      p.fullName.toLowerCase().includes(query.toLowerCase()) ||
      (p.protocolCode || '').toLowerCase().includes(query.toLowerCase()) ||
      p.cpf.includes(query) ||
      p.email.toLowerCase().includes(query.toLowerCase()) ||
      p.phone.includes(query),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar paciente por nome, protocolo, CPF, telefone ou e-mail..."
            className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-[#0EA5E9]"
          />
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          Novo Paciente
        </button>
      </div>

      {!canAccessClinical && (
        <div className="p-3.5 text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg">
          Sigilo Médico Ativo: este perfil visualiza e atualiza apenas dados cadastrais e de
          convênio. Alergias, condições crônicas e prontuários eletrônicos são restritos aos
          médicos.
        </div>
      )}

      {deleteError && (
        <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {deleteError}
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden lg:block bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">Paciente</th>
              <th className="py-3 px-4">Contato</th>
              <th className="py-3 px-4">Nascimento / CPF</th>
              <th className="py-3 px-4">Convênio</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  Nenhum paciente encontrado.
                </td>
              </tr>
            ) : (
              filtered.map((pat) => {
                const lgpdStatus = resolvePatientLgpdStatus(pat);
                const lgpdBadge = LGPD_BADGE_MAP[lgpdStatus];
                return (
                <tr key={pat.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-slate-900">{pat.fullName}</p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium border rounded-md ${lgpdBadge.className}`}
                      >
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        {lgpdBadge.label}
                      </span>
                    </div>
                    {pat.protocolCode && (
                      <p className="text-[11px] font-mono text-[#0284C7] tabular-nums">
                        Protocolo: {pat.protocolCode}
                      </p>
                    )}
                    {canAccessClinical && pat.allergies.length > 0 && (
                      <p className="text-xs text-red-700">
                        Alergia: {pat.allergies.join(', ')}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <p className="font-mono tabular-nums">{pat.phone}</p>
                    <p className="truncate max-w-[200px]">{pat.email || '—'}</p>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-slate-600 tabular-nums">
                    <p>{pat.birthDate}</p>
                    <p>{pat.cpf || 'Sem CPF'}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{pat.insurance}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      {lgpdStatus !== 'ativo' && (
                        <button
                          type="button"
                          disabled={quickConsentId === pat.id}
                          onClick={() => void handleQuickConsent(pat.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          {quickConsentId === pat.id ? 'Salvando...' : 'Coletar LGPD'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(pat)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-lg"
                      >
                        Editar
                      </button>
                      {canAccessClinical && (
                        <button
                          type="button"
                          onClick={() => onOpenEhr(pat.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          Prontuário
                        </button>
                      )}
                      {confirmDeleteId === pat.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeletePatient(pat.id)}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(pat.id)}
                          aria-label={`Excluir ${pat.fullName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Excluir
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

      {/* Mobile / Tablet Stacked Cards */}
      <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-4">
        {filtered.map((pat) => {
          const lgpdStatus = resolvePatientLgpdStatus(pat);
          const lgpdBadge = LGPD_BADGE_MAP[lgpdStatus];
          return (
          <div
            key={pat.id}
            className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{pat.fullName}</p>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium border rounded-md ${lgpdBadge.className}`}
                >
                  {lgpdBadge.label}
                </span>
              </div>
              {pat.protocolCode && (
                <p className="text-[11px] font-mono text-[#0284C7] tabular-nums">
                  Protocolo: {pat.protocolCode}
                </p>
              )}
              <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                {pat.birthDate} · {pat.insurance}
              </p>
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <p className="font-mono tabular-nums">{pat.phone}</p>
              <p className="truncate">{pat.email || '—'}</p>
            </div>
            {canAccessClinical && pat.allergies.length > 0 && (
              <p className="text-xs text-red-700">Alergia: {pat.allergies.join(', ')}</p>
            )}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
              {lgpdStatus !== 'ativo' && (
                <button
                  type="button"
                  disabled={quickConsentId === pat.id}
                  onClick={() => void handleQuickConsent(pat.id)}
                  className="w-full py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg"
                >
                  {quickConsentId === pat.id ? 'Salvando...' : 'Registrar Consentimento LGPD'}
                </button>
              )}
              <button
                type="button"
                onClick={() => openEditModal(pat)}
                className="flex-1 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                Editar Cadastro
              </button>
              {canAccessClinical && (
                <button
                  type="button"
                  onClick={() => onOpenEhr(pat.id)}
                  className="flex-1 py-2 text-xs font-medium text-[#0284C7] bg-sky-50 rounded-lg"
                >
                  Prontuário
                </button>
              )}
              {confirmDeleteId === pat.id ? (
                <div className="w-full flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleDeletePatient(pat.id)}
                    className="flex-1 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                  >
                    Confirmar exclusão
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-3 py-2 text-xs text-slate-600 border border-slate-200 rounded-lg"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(pat.id)}
                  className="px-3 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                >
                  Excluir
                </button>
              )}
            </div>
          </div>
          );
        })}
      </div>

      {/* Patient Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200/80 rounded-2xl w-full max-w-2xl p-6 space-y-5 my-8 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingPatient ? 'Editar Cadastro do Paciente' : 'Cadastrar Novo Paciente'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">CPF</label>
                  <input
                    type="text"
                    value={cpf}
                    onChange={(e) => setCpf(e.target.value)}
                    placeholder="000.000.000-00"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">RG</label>
                  <input
                    type="text"
                    value={rg}
                    onChange={(e) => setRg(e.target.value)}
                    placeholder="00.000.000-0"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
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
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sexo (quando clinicamente necessário)
                  </label>
                  <select
                    value={sex}
                    onChange={(e) =>
                      setSex(
                        e.target.value as 'Feminino' | 'Masculino' | 'Outro' | 'Não informado',
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Não informado">Não informado</option>
                    <option value="Feminino">Feminino</option>
                    <option value="Masculino">Masculino</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Telefone Principal *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
                  <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="Opcional se igual ao telefone"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">E-mail</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Convênio</label>
                  <input
                    type="text"
                    value={insurance}
                    onChange={(e) => setInsurance(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nº da Carteirinha
                  </label>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Responsável Legal
                  </label>
                  <input
                    type="text"
                    value={legalGuardian}
                    onChange={(e) => setLegalGuardian(e.target.value)}
                    placeholder="Para menores ou dependentes"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contato de Emergência
                  </label>
                  <input
                    type="text"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Endereço</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Observações Administrativas
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                {canAccessClinical && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tipo Sanguíneo
                      </label>
                      <select
                        value={bloodType}
                        onChange={(e) => setBloodType(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Não informado">Não informado</option>
                        <option value="O+">O+</option>
                        <option value="O-">O-</option>
                        <option value="A+">A+</option>
                        <option value="A-">A-</option>
                        <option value="B+">B+</option>
                        <option value="B-">B-</option>
                        <option value="AB+">AB+</option>
                        <option value="AB-">AB-</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Alergias (separadas por vírgula)
                      </label>
                      <input
                        type="text"
                        value={allergiesText}
                        onChange={(e) => setAllergiesText(e.target.value)}
                        placeholder="Dipirona, Penicilina"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Medicamentos em Uso (separados por vírgula)
                      </label>
                      <input
                        type="text"
                        value={medicationsInUseText}
                        onChange={(e) => setMedicationsInUseText(e.target.value)}
                        placeholder="Losartana 50mg, Metformina 850mg"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Condições Crônicas (separadas por vírgula)
                      </label>
                      <input
                        type="text"
                        value={chronicText}
                        onChange={(e) => setChronicText(e.target.value)}
                        placeholder="Hipertensão, Diabetes tipo 2"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Histórico Médico Pregresso
                      </label>
                      <textarea
                        rows={2}
                        value={medicalHistory}
                        onChange={(e) => setMedicalHistory(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Histórico Odontológico
                      </label>
                      <textarea
                        rows={2}
                        value={dentalHistory}
                        onChange={(e) => setDentalHistory(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                  <span>Conformidade LGPD — Consentimento de Coleta e Dados Sensíveis</span>
                </div>
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lgpdConsentAccepted}
                    onChange={(e) => setLgpdConsentAccepted(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                  />
                  <span>
                    Consentimento livre, informado e inequívoco coletado do paciente ou responsável
                    legal (gera registro auditável na recepção).
                  </span>
                </label>
                {lgpdConsentAccepted && (
                  <div className="pl-6 space-y-2">
                    <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lgpdSensitiveHealthConsent}
                        onChange={(e) => setLgpdSensitiveHealthConsent(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                      />
                      <span>
                        Autoriza tratamento de dados sensíveis de saúde (prontuário, exames e
                        prescrições — Art. 11 LGPD).
                      </span>
                    </label>
                    <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lgpdCommunicationsConsent}
                        onChange={(e) => setLgpdCommunicationsConsent(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                      />
                      <span>
                        Autoriza comunicações e lembretes de consultas via WhatsApp / e-mail.
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {editingPatient && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      <Paperclip className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                      <span>Anexos do Paciente (Exames, PDFs e Fotografias)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={attachCategory}
                        onChange={(e) =>
                          setAttachCategory(
                            e.target.value as 'Exame' | 'Documento' | 'Fotografia' | 'PDF',
                          )
                        }
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Exame">Exame</option>
                        <option value="Documento">Documento</option>
                        <option value="Fotografia">Fotografia</option>
                        <option value="PDF">PDF</option>
                      </select>
                      <label className="px-3 py-1.5 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg cursor-pointer">
                        {uploadingAttach ? 'Enviando...' : 'Anexar Arquivo'}
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          className="hidden"
                          disabled={uploadingAttach}
                          onChange={(e) => void handleUploadAttachment(e)}
                        />
                      </label>
                    </div>
                  </div>
                  {attachments.length === 0 ? (
                    <p className="text-xs text-slate-500">Nenhum anexo enviado para este paciente.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 truncate">{att.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {att.category} · {new Date(att.uploadedAt).toLocaleDateString('pt-BR')}
                            </p>
                          </div>
                          {att.dataUrl && (
                            <a
                              href={att.dataUrl}
                              download={att.name}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0284C7] bg-white border border-slate-200 hover:bg-slate-100 rounded-md shrink-0"
                            >
                              <Download className="w-3 h-3" aria-hidden="true" />
                              Baixar
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {saving ? 'Salvando...' : 'Salvar Cadastro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
