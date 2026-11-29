import React, { useEffect, useState } from 'react';
import { KeyRound, Pencil, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import type { AuditLogEntry, ClinicUnit, StaffMember, StaffRole } from '../types.ts';

interface StaffRow extends StaffMember {
  hasPassword: boolean;
}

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

interface StaffManagementTabProps {
  onStaffUpdated?: () => void;
}

export function StaffManagementTab({ onStaffUpdated }: StaffManagementTabProps) {
  const { authFetch, user } = useAuth();
  const toast = useToast();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [units, setUnits] = useState<ClinicUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffRow | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('doctor');
  const [councilType, setCouncilType] = useState<'CRM' | 'CRO' | 'Outro'>('CRM');
  const [crm, setCrm] = useState('');
  const [councilUf, setCouncilUf] = useState('SP');
  const [rqe, setRqe] = useState('');
  const [cpf, setCpf] = useState('');
  const [phone, setPhone] = useState('');
  const [scheduleHours, setScheduleHours] = useState('');
  const [registrationStatus, setRegistrationStatus] = useState<'validado' | 'pendente' | 'suspenso'>('validado');
  const [unitId, setUnitId] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [passwordModalMember, setPasswordModalMember] = useState<StaffRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isDeveloper = user?.role === 'developer';
  const canCreateMember = isDeveloper;

  async function loadStaff() {
    setLoading(true);
    try {
      const [res, unitRes] = await Promise.all([
        authFetch('/api/admin/staff'),
        authFetch('/api/admin/units'),
      ]);
      if (res.ok) {
        const data = (await res.json()) as { staff: StaffRow[] };
        setStaff(data.staff);
      }
      if (unitRes.ok) {
        const uData = (await unitRes.json()) as { units?: ClinicUnit[] };
        setUnits(uData.units || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStaff();
  }, []);

  function openCreateModal() {
    setError('');
    setSuccessMsg('');
    setEditingMember(null);
    setName('');
    setEmail('');
    setRole('doctor');
    setCouncilType('CRM');
    setCrm('');
    setCouncilUf('SP');
    setRqe('');
    setCpf('');
    setPhone('');
    setScheduleHours('');
    setRegistrationStatus('validado');
    setUnitId('');
    setSpecialty('');
    setPassword('');
    setModalOpen(true);
  }

  function openEditModal(member: StaffRow) {
    setError('');
    setSuccessMsg('');
    setEditingMember(member);
    setName(member.name);
    setEmail(member.email);
    setRole(member.role);
    setCouncilType(member.councilType || (member.role === 'dentist' ? 'CRO' : 'CRM'));
    setCrm(member.crm || '');
    setCouncilUf(member.councilUf || 'SP');
    setRqe(member.rqe || '');
    setCpf(member.cpf || '');
    setPhone(member.phone || '');
    setScheduleHours(member.scheduleHours || '');
    setRegistrationStatus(member.registrationStatus || 'validado');
    setUnitId(member.unitId || '');
    setSpecialty(member.specialty || '');
    setPassword('');
    setModalOpen(true);
  }

  async function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const isEditing = Boolean(editingMember);
      const url = isEditing ? `/api/admin/staff/${editingMember!.id}` : '/api/admin/staff';
      const method = isEditing ? 'PATCH' : 'POST';

      const payload: Record<string, unknown> = {
        name,
        email,
        role,
        councilType,
        crm,
        councilUf,
        rqe,
        cpf,
        phone,
        scheduleHours,
        registrationStatus,
        unitId: unitId || undefined,
        specialty,
      };
      if (password.trim()) {
        payload.password = password;
      }

      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao salvar membro da equipe.');
        toast.error('Erro ao salvar membro', data.error);
        return;
      }
      setModalOpen(false);
      setEditingMember(null);
      const msg = isEditing ? 'Dados do membro atualizados com sucesso.' : 'Novo membro criado com sucesso.';
      setSuccessMsg(msg);
      toast.success(msg, name);
      await loadStaff();
      onStaffUpdated?.();
    } catch {
      setError('Falha ao conectar ao servidor.');
      toast.error('Falha ao conectar ao servidor');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(member: StaffRow) {
    setError('');
    setSuccessMsg('');
    const res = await authFetch(`/api/admin/staff/${member.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !member.active }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Erro ao atualizar status.');
      toast.error('Erro ao atualizar status', data.error);
      return;
    }
    toast.info(member.active ? `${member.name} desativado(a)` : `${member.name} reativado(a)`);
    await loadStaff();
    onStaffUpdated?.();
  }

  async function handleDeleteMember(member: StaffRow) {
    setError('');
    setSuccessMsg('');
    const res = await authFetch(`/api/admin/staff/${member.id}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Erro ao excluir membro.');
      toast.error('Erro ao remover membro', data.error);
      return;
    }
    setConfirmDeleteId(null);
    setSuccessMsg(`Membro ${member.name} removido da equipe.`);
    toast.info(`Membro ${member.name} removido`);
    await loadStaff();
    onStaffUpdated?.();
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!passwordModalMember) return;
    setError('');
    setSuccessMsg('');
    const res = await authFetch(`/api/admin/staff/${passwordModalMember.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ password: newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Erro ao definir senha.');
      toast.error('Erro ao definir senha', data.error);
      return;
    }
    const targetName = passwordModalMember.name;
    setPasswordModalMember(null);
    setNewPassword('');
    setSuccessMsg(`Senha de ${targetName} atualizada.`);
    toast.success('Senha atualizada', targetName);
    await loadStaff();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Equipe Clínica & Permissões (RBAC)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Acesso exclusivo do Desenvolvedor para criar, editar, definir senhas e remover membros da
            equipe (o perfil Desenvolvedor é protegido).
          </p>
        </div>
        {canCreateMember && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg whitespace-nowrap self-start sm:self-auto transition-colors"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            Novo Membro da Equipe
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="h-40 bg-white border border-slate-200/80 rounded-2xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {staff.map((m) => {
            const isProtectedDeveloper = m.role === 'developer';
            const canEditThis = isDeveloper && !isProtectedDeveloper;
            const canDeleteThis = isDeveloper && !isProtectedDeveloper && m.id !== user?.id;

            return (
              <div
                key={m.id}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {ROLE_LABELS[m.role]} {m.crm ? `· ${m.crm}` : ''}
                      {m.councilUf ? `/${m.councilUf}` : ''}
                      {m.rqe ? ` · RQE ${m.rqe}` : ''}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">{m.name}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">{m.email}</p>
                    {m.specialty && (
                      <p className="text-xs text-slate-500 mt-1">{m.specialty}</p>
                    )}
                    {(m.role === 'doctor' || m.role === 'dentist' || m.role === 'health_pro') && (
                      <p
                        className={`text-[11px] font-medium mt-1 ${
                          m.registrationStatus === 'validado'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        Registro: {m.registrationStatus || 'validado'}
                      </p>
                    )}
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      m.active ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {m.active ? 'Ativo' : 'Inativo'}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">
                    {isProtectedDeveloper
                      ? 'Protegido · Não editável nem excluível'
                      : m.hasPassword
                        ? 'Login habilitado'
                        : 'Sem senha definida'}
                  </span>

                  {!isProtectedDeveloper && (canEditThis || canDeleteThis) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {canEditThis && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPasswordModalMember(m);
                              setNewPassword('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                          >
                            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                            {m.hasPassword ? 'Senha' : 'Definir senha'}
                          </button>
                          {m.id !== user?.id && (
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(m)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                            >
                              {m.active ? 'Desativar' : 'Reativar'}
                            </button>
                          )}
                        </>
                      )}

                      {canDeleteThis &&
                        (confirmDeleteId === m.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteMember(m)}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                            >
                              Confirmar exclusão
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
                            onClick={() => setConfirmDeleteId(m.id)}
                            aria-label={`Excluir ${m.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Excluir
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200/80 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingMember ? `Editar Membro · ${editingMember.name}` : 'Adicionar Membro da Equipe'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingMember(null);
                }}
                aria-label="Fechar"
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Login ou E-mail Profissional *
                  </label>
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario ou nome@clinicapro.com.br"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Perfil *</label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const nextRole = e.target.value as StaffRole;
                      setRole(nextRole);
                      if (nextRole === 'dentist') setCouncilType('CRO');
                      else if (nextRole === 'doctor') setCouncilType('CRM');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="owner">Proprietário — Gestão Total</option>
                    <option value="manager">Gerente — Equipe + Agenda</option>
                    <option value="doctor">Médico(a) — Agenda + Prontuários + IA</option>
                    <option value="dentist">Dentista — Agenda + Odontograma + PEP</option>
                    <option value="health_pro">Profissional de Saúde — Agenda + PEP</option>
                    <option value="reception">Recepção — Agenda + Cadastros</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Telefone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unidade</label>
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Matriz (Geral)</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {(role === 'doctor' || role === 'dentist' || role === 'health_pro') && (
                <div className="space-y-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Conselho</label>
                      <select
                        value={councilType}
                        onChange={(e) => setCouncilType(e.target.value as 'CRM' | 'CRO' | 'Outro')}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="CRM">CRM</option>
                        <option value="CRO">CRO</option>
                        <option value="Outro">Outro</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Número do Registro
                      </label>
                      <input
                        type="text"
                        value={crm}
                        onChange={(e) => setCrm(e.target.value)}
                        placeholder={councilType === 'CRO' ? 'CRO-SP 95.400' : 'CRM-SP 185.000'}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">UF</label>
                      <input
                        type="text"
                        maxLength={2}
                        value={councilUf}
                        onChange={(e) => setCouncilUf(e.target.value.toUpperCase())}
                        placeholder="SP"
                        className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Especialidade
                      </label>
                      <input
                        type="text"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder="Endocrinologia / Implantodontia"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">RQE</label>
                      <input
                        type="text"
                        value={rqe}
                        onChange={(e) => setRqe(e.target.value)}
                        placeholder="Opcional"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Situação do Registro
                      </label>
                      <select
                        value={registrationStatus}
                        onChange={(e) =>
                          setRegistrationStatus(
                            e.target.value as 'validado' | 'pendente' | 'suspenso',
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="validado">Validado (Emite Docs)</option>
                        <option value="pendente">Pendente (Bloqueia Docs)</option>
                        <option value="suspenso">Suspenso</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Horários de Atendimento
                    </label>
                    <input
                      type="text"
                      value={scheduleHours}
                      onChange={(e) => setScheduleHours(e.target.value)}
                      placeholder="Seg a Sex · 08h às 17h"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {editingMember
                    ? 'Nova Senha (deixe em branco para manter a atual)'
                    : 'Senha Inicial (mín. 6 caracteres) *'}
                </label>
                <input
                  type="password"
                  required={!editingMember}
                  minLength={editingMember && !password ? undefined : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingMember(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                >
                  {submitting
                    ? 'Salvando...'
                    : editingMember
                      ? 'Salvar Alterações'
                      : 'Criar Acesso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passwordModalMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200/80 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Definir Senha · {passwordModalMember.name}
              </h3>
              <button
                type="button"
                onClick={() => setPasswordModalMember(null)}
                aria-label="Fechar"
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nova Senha (mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasswordModalMember(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                >
                  Atualizar Senha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AuditLogTab() {
  const { authFetch } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await authFetch('/api/admin/audit-logs');
        if (res.ok) {
          const data = (await res.json()) as { logs: AuditLogEntry[] };
          setLogs(data.logs);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [authFetch]);

  const filteredLogs = logs.filter((log) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      log.summary.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#0EA5E9]" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Registro de Auditoria & Rastreabilidade LGPD
            </h2>
            <p className="text-xs text-slate-600">
              Todo acesso, criação ou aditamento em prontuários eletrônicos e agendamentos é
              registrado automaticamente.
            </p>
          </div>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrar por ação ou responsável..."
          className="w-full sm:w-64 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
        />
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200/80 rounded-2xl animate-pulse" />
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          {filteredLogs.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              Nenhum evento de auditoria registrado para o filtro atual.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-medium text-slate-900">{log.summary}</p>
                    <p className="text-slate-500 font-mono">
                      {log.action} · {log.actorName} ({ROLE_LABELS[log.actorRole]})
                    </p>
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
    </div>
  );
}
