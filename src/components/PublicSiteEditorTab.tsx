import React, { useEffect, useState } from 'react';
import { CheckCircle2, Globe, MessageCircle, Plus, Save, Share2, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { applyClinicTheme } from '../lib/theme.ts';
import type { FloatingButtonsConfig, PublicSiteConfig, StaffMember } from '../types.ts';

const DEFAULT_FLOATING_BUTTONS: FloatingButtonsConfig = {
  position: 'right',
  whatsapp: {
    enabled: true,
    label: 'Falar no WhatsApp',
    url: '5511930904420',
    message: 'Olá! Gostaria de informações sobre atendimento na ClínicaPro.',
  },
  instagram: {
    enabled: true,
    label: 'Seguir no Instagram',
    url: 'https://www.instagram.com/',
  },
};

interface PublicSiteEditorTabProps {
  onPreviewPublicSite: () => void;
  onSiteConfigUpdated?: () => void;
  onDoctorsUpdated?: () => void;
}

export function PublicSiteEditorTab({
  onPreviewPublicSite,
  onSiteConfigUpdated,
  onDoctorsUpdated,
}: PublicSiteEditorTabProps) {
  const { authFetch } = useAuth();
  const toast = useToast();
  const [config, setConfig] = useState<PublicSiteConfig | null>(null);
  const [doctors, setDoctors] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingDoctorId, setSavingDoctorId] = useState<string | null>(null);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [addingDoctor, setAddingDoctor] = useState(false);
  const [showAddDoctorForm, setShowAddDoctorForm] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newDocRole, setNewDocRole] = useState<'doctor' | 'dentist' | 'health_pro'>('doctor');
  const [newDocSpecialty, setNewDocSpecialty] = useState('');
  const [newDocCrm, setNewDocCrm] = useState('');
  const [newDocDuration, setNewDocDuration] = useState(30);
  const [newDocBio, setNewDocBio] = useState('');
  const [newDocIsPublic, setNewDocIsPublic] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function loadSiteConfig() {
      setLoading(true);
      try {
        const res = await authFetch('/api/admin/site-config');
        if (res.ok) {
          const data = (await res.json()) as {
            siteConfig: PublicSiteConfig;
            doctors: StaffMember[];
          };
          if (active) {
            setConfig({
              ...data.siteConfig,
              floatingButtons: data.siteConfig.floatingButtons || DEFAULT_FLOATING_BUTTONS,
            });
            applyClinicTheme(data.siteConfig?.primaryColor, data.siteConfig?.secondaryColor);
            setDoctors(data.doctors);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSiteConfig();
    return () => {
      active = false;
    };
  }, [authFetch]);

  async function handleSaveSiteConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const res = await authFetch('/api/admin/site-config', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao salvar dados do site público.');
        toast.error('Erro ao publicar configurações', data.error);
        return;
      }
      setConfig(data.siteConfig);
      applyClinicTheme(data.siteConfig?.primaryColor, data.siteConfig?.secondaryColor);
      setSuccessMsg('Alterações publicadas no site público com sucesso.');
      toast.success('Site público atualizado', 'Alterações da marca publicadas com sucesso.');
      onSiteConfigUpdated?.();
    } catch {
      setError('Falha de comunicação ao salvar configurações.');
      toast.error('Falha ao salvar configurações');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDoctorProfile(doc: StaffMember) {
    setError('');
    setSuccessMsg('');
    setSavingDoctorId(doc.id);
    try {
      const res = await authFetch(`/api/admin/public-doctors/${doc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: doc.name,
          role: doc.role,
          specialty: doc.specialty || '',
          crm: doc.crm || '',
          bio: doc.bio || '',
          consultationDurationMin: doc.consultationDurationMin || 30,
          isPublicDoctor: doc.isPublicDoctor !== false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao atualizar perfil do médico.');
        toast.error('Erro ao atualizar profissional', data.error);
        return;
      }
      setDoctors((prev) => prev.map((d) => (d.id === doc.id ? data.staff : d)));
      setSuccessMsg(`Perfil público de ${doc.name} atualizado.`);
      toast.success('Perfil público atualizado', doc.name);
      onDoctorsUpdated?.();
    } catch {
      setError('Erro ao atualizar perfil público do profissional.');
      toast.error('Erro ao atualizar profissional');
    } finally {
      setSavingDoctorId(null);
    }
  }

  async function handleAddPublicDoctor(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setAddingDoctor(true);
    try {
      const res = await authFetch('/api/admin/public-doctors', {
        method: 'POST',
        body: JSON.stringify({
          name: newDocName,
          role: newDocRole,
          specialty: newDocSpecialty,
          crm: newDocCrm,
          consultationDurationMin: newDocDuration,
          bio: newDocBio,
          isPublicDoctor: newDocIsPublic,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao adicionar profissional ao site público.');
        toast.error('Erro ao adicionar profissional', data.error);
        return;
      }
      setDoctors((prev) => [...prev, data.staff]);
      setSuccessMsg(`Profissional ${data.staff.name} adicionado ao site público.`);
      toast.success('Profissional publicado no site', data.staff.name);
      setShowAddDoctorForm(false);
      setNewDocName('');
      setNewDocRole('doctor');
      setNewDocSpecialty('');
      setNewDocCrm('');
      setNewDocDuration(30);
      setNewDocBio('');
      setNewDocIsPublic(true);
      onDoctorsUpdated?.();
    } catch {
      setError('Falha ao adicionar profissional.');
      toast.error('Falha ao adicionar profissional');
    } finally {
      setAddingDoctor(false);
    }
  }

  async function handleRemovePublicDoctor(doc: StaffMember) {
    setError('');
    setSuccessMsg('');
    try {
      const res = await authFetch(`/api/admin/public-doctors/${doc.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao remover profissional.');
        toast.error('Erro ao remover profissional', data.error);
        return;
      }
      setDoctors((prev) => prev.filter((d) => d.id !== doc.id));
      setConfirmDeleteDocId(null);
      setSuccessMsg(`Profissional ${doc.name} removido do site público.`);
      toast.info('Profissional removido do site público', doc.name);
      onDoctorsUpdated?.();
    } catch {
      setError('Falha ao remover profissional.');
      toast.error('Falha ao remover profissional');
    }
  }

  if (loading || !config) {
    return (
      <div className="space-y-4">
        <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Editor do Site Público (Membro Desenvolvedor)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Edite textos institucionais, endereço, telefone, especialidades, indicadores e perfis do
            corpo clínico exibidos aos pacientes.
          </p>
        </div>
        <button
          type="button"
          onClick={onPreviewPublicSite}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Globe className="w-4 h-4" aria-hidden="true" />
          Visualizar Site Público
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSaveSiteConfig} className="space-y-6">
        {/* Identidade White Label & Contato */}
        <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            01. Identidade White Label, Dados Legais, Endereço e Horários
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome da Clínica *
              </label>
              <input
                type="text"
                required
                value={config.clinicName}
                onChange={(e) => setConfig({ ...config, clinicName: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome Fantasia (White Label)
              </label>
              <input
                type="text"
                value={config.tradeName || ''}
                onChange={(e) => setConfig({ ...config, tradeName: e.target.value })}
                placeholder="Ex: ClínicaPro"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Razão Social
              </label>
              <input
                type="text"
                value={config.legalName || ''}
                onChange={(e) => setConfig({ ...config, legalName: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">CNPJ</label>
              <input
                type="text"
                value={config.cnpj || ''}
                onChange={(e) => setConfig({ ...config, cnpj: e.target.value })}
                placeholder="00.000.000/0001-00"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Telefone / Central de Atendimento
              </label>
              <input
                type="text"
                value={config.phone}
                onChange={(e) => setConfig({ ...config, phone: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                E-mail Institucional
              </label>
              <input
                type="email"
                value={config.email || ''}
                onChange={(e) => setConfig({ ...config, email: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Site Oficial</label>
              <input
                type="text"
                value={config.website || ''}
                onChange={(e) => setConfig({ ...config, website: e.target.value })}
                placeholder="https://..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Responsável Técnico
              </label>
              <input
                type="text"
                value={config.technicalDirector || ''}
                onChange={(e) => setConfig({ ...config, technicalDirector: e.target.value })}
                placeholder="Dr(a). Nome Completo"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CRM / CRO do Responsável Técnico
              </label>
              <input
                type="text"
                value={config.technicalDirectorRegister || ''}
                onChange={(e) =>
                  setConfig({ ...config, technicalDirectorRegister: e.target.value })
                }
                placeholder="CRM-SP 000000"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Endereço Completo *
              </label>
              <input
                type="text"
                required
                value={config.address}
                onChange={(e) => setConfig({ ...config, address: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Horário de Funcionamento
              </label>
              <input
                type="text"
                value={config.hours}
                onChange={(e) => setConfig({ ...config, hours: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cor Principal & Secundária
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Cor principal"
                  value={config.primaryColor || '#0EA5E9'}
                  onChange={(e) => setConfig({ ...config, primaryColor: e.target.value })}
                  className="h-9 w-12 p-0.5 border border-slate-300 rounded-lg bg-white"
                />
                <input
                  type="color"
                  aria-label="Cor secundária"
                  value={config.secondaryColor || '#0284C7'}
                  onChange={(e) => setConfig({ ...config, secondaryColor: e.target.value })}
                  className="h-9 w-12 p-0.5 border border-slate-300 rounded-lg bg-white"
                />
                <span className="text-xs font-mono text-slate-500">
                  {config.primaryColor || '#0EA5E9'}
                </span>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Logotipo (URL ou Upload de Imagem)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={config.logoUrl || ''}
                  onChange={(e) => setConfig({ ...config, logoUrl: e.target.value })}
                  placeholder="https://... ou envie uma imagem"
                  className="flex-1 min-w-[200px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <label className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
                  Enviar Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setConfig({ ...config, logoUrl: reader.result });
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rodapé Padrão dos Documentos / Receitas PDF
              </label>
              <input
                type="text"
                value={config.documentFooterText || ''}
                onChange={(e) => setConfig({ ...config, documentFooterText: e.target.value })}
                placeholder="Documento emitido eletronicamente..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nota de Sigilo / Rodapé do Site
              </label>
              <input
                type="text"
                value={config.footerPrivacyNote}
                onChange={(e) => setConfig({ ...config, footerPrivacyNote: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </section>

        {/* Seção Principal (Hero) & Métricas */}
        <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            02. Capa Principal (Hero) & Indicadores
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Subtítulo de Localização / Destaque
              </label>
              <input
                type="text"
                value={config.heroKicker}
                onChange={(e) => setConfig({ ...config, heroKicker: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título Principal (H1) *
              </label>
              <input
                type="text"
                required
                value={config.heroTitle}
                onChange={(e) => setConfig({ ...config, heroTitle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Descrição da Capa
              </label>
              <textarea
                rows={3}
                value={config.heroDescription}
                onChange={(e) => setConfig({ ...config, heroDescription: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="pt-2">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Indicadores da Faixa Inicial (4 colunas)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {config.metrics.map((metric, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                  >
                    <input
                      type="text"
                      value={metric.value}
                      onChange={(e) => {
                        const next = config.metrics.slice();
                        next[idx] = { ...metric, value: e.target.value };
                        setConfig({ ...config, metrics: next });
                      }}
                      placeholder="Ex: 18.400+"
                      className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold bg-white border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      value={metric.label}
                      onChange={(e) => {
                        const next = config.metrics.slice();
                        next[idx] = { ...metric, label: e.target.value };
                        setConfig({ ...config, metrics: next });
                      }}
                      placeholder="Descrição do indicador"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Especialidades & Estrutura */}
        <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            03. Especialidades & Infraestrutura
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título da Seção Especialidades
              </label>
              <input
                type="text"
                value={config.specialtiesHeading}
                onChange={(e) => setConfig({ ...config, specialtiesHeading: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título da Seção Corpo Clínico
              </label>
              <input
                type="text"
                value={config.doctorsHeading}
                onChange={(e) => setConfig({ ...config, doctorsHeading: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Subtítulo da Seção Especialidades
              </label>
              <textarea
                rows={2}
                value={config.specialtiesSubheading}
                onChange={(e) => setConfig({ ...config, specialtiesSubheading: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Destaque dos Consultórios
              </label>
              <input
                type="text"
                value={config.facilityTitle}
                onChange={(e) => setConfig({ ...config, facilityTitle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg mb-2"
              />
              <textarea
                rows={2}
                value={config.facilityDescription}
                onChange={(e) => setConfig({ ...config, facilityDescription: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">
                Lista de Especialidades Exibidas ({config.specialtiesList.length})
              </p>
              {config.specialtiesList.length < 8 && (
                <button
                  type="button"
                  onClick={() =>
                    setConfig({
                      ...config,
                      specialtiesList: [
                        ...config.specialtiesList,
                        {
                          title: `0${config.specialtiesList.length + 1}. Nova Especialidade`,
                          description: 'Descrição do atendimento especializado.',
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Adicionar Especialidade
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {config.specialtiesList.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => {
                        const next = config.specialtiesList.slice();
                        next[idx] = { ...item, title: e.target.value };
                        setConfig({ ...config, specialtiesList: next });
                      }}
                      className="flex-1 px-2.5 py-1.5 text-sm font-medium bg-white border border-slate-300 rounded-md"
                    />
                    {config.specialtiesList.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remover especialidade"
                        onClick={() => {
                          setConfig({
                            ...config,
                            specialtiesList: config.specialtiesList.filter((_, i) => i !== idx),
                          });
                        }}
                        className="p-1.5 text-slate-500 hover:text-red-700 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={item.description}
                    onChange={(e) => {
                      const next = config.specialtiesList.slice();
                      next[idx] = { ...item, description: e.target.value };
                      setConfig({ ...config, specialtiesList: next });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Botões Flutuantes (WhatsApp e Instagram) */}
        <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                04. Botões Flutuantes (WhatsApp e Instagram)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ative, desative e personalize textos, links, número do WhatsApp, mensagem automática e
                posição na tela.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor="floating-position"
                className="text-xs font-medium text-slate-700 whitespace-nowrap"
              >
                Posição:
              </label>
              <select
                id="floating-position"
                value={config.floatingButtons?.position || 'right'}
                onChange={(e) => {
                  const fb = config.floatingButtons || DEFAULT_FLOATING_BUTTONS;
                  setConfig({
                    ...config,
                    floatingButtons: {
                      ...fb,
                      position: e.target.value === 'left' ? 'left' : 'right',
                    },
                  });
                }}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="right">Canto inferior direito</option>
                <option value="left">Canto inferior esquerdo</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(() => {
              const fb = config.floatingButtons || DEFAULT_FLOATING_BUTTONS;
              const updateFb = (nextFb: FloatingButtonsConfig) =>
                setConfig({ ...config, floatingButtons: nextFb });

              return (
                <>
                  {/* WhatsApp */}
                  <div className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <MessageCircle className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                        Botão WhatsApp
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fb.whatsapp.enabled}
                          onChange={(e) =>
                            updateFb({
                              ...fb,
                              whatsapp: { ...fb.whatsapp, enabled: e.target.checked },
                            })
                          }
                          className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                        />
                        Exibir
                      </label>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Texto / Rótulo
                      </label>
                      <input
                        type="text"
                        value={fb.whatsapp.label}
                        onChange={(e) =>
                          updateFb({
                            ...fb,
                            whatsapp: { ...fb.whatsapp, label: e.target.value },
                          })
                        }
                        placeholder="Ex: Falar no WhatsApp"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Número (com DDI/DDD) ou Link wa.me
                      </label>
                      <input
                        type="text"
                        value={fb.whatsapp.url}
                        onChange={(e) =>
                          updateFb({
                            ...fb,
                            whatsapp: { ...fb.whatsapp, url: e.target.value },
                          })
                        }
                        placeholder="5511999999999 ou https://wa.me/..."
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Mensagem Inicial Automática
                      </label>
                      <input
                        type="text"
                        value={fb.whatsapp.message || ''}
                        onChange={(e) =>
                          updateFb({
                            ...fb,
                            whatsapp: { ...fb.whatsapp, message: e.target.value },
                          })
                        }
                        placeholder="Olá! Gostaria de agendar uma consulta."
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>

                  {/* Instagram */}
                  <div className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <Share2 className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                        Botão Instagram
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fb.instagram.enabled}
                          onChange={(e) =>
                            updateFb({
                              ...fb,
                              instagram: { ...fb.instagram, enabled: e.target.checked },
                            })
                          }
                          className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                        />
                        Exibir
                      </label>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Texto / Rótulo
                      </label>
                      <input
                        type="text"
                        value={fb.instagram.label}
                        onChange={(e) =>
                          updateFb({
                            ...fb,
                            instagram: { ...fb.instagram, label: e.target.value },
                          })
                        }
                        placeholder="Ex: Seguir no Instagram"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Link do Perfil ou @usuario
                      </label>
                      <input
                        type="text"
                        value={fb.instagram.url}
                        onChange={(e) =>
                          updateFb({
                            ...fb,
                            instagram: { ...fb.instagram, url: e.target.value },
                          })
                        }
                        placeholder="https://instagram.com/suaclinica ou @suaclinica"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono"
                      />
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {saving ? 'Publicando alterações...' : 'Salvar Alterações no Site Público'}
            </button>
          </div>
        </section>
      </form>

      {/* Perfis Públicos do Corpo Clínico */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              05. Membros e Profissionais Exibidos no Site Público
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Adicione, edite ou remova membros do corpo clínico exibidos no site público e na
              agenda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddDoctorForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {showAddDoctorForm ? 'Fechar Formulário' : 'Adicionar Profissional'}
          </button>
        </div>

        {showAddDoctorForm && (
          <form
            onSubmit={handleAddPublicDoctor}
            className="p-5 bg-sky-50/40 border border-sky-200 rounded-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900">
                Novo Profissional para o Site Público
              </p>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newDocIsPublic}
                  onChange={(e) => setNewDocIsPublic(e.target.checked)}
                  className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                />
                Exibir no site público
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  placeholder="Dr(a). Nome Completo"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Categoria *
                </label>
                <select
                  value={newDocRole}
                  onChange={(e) =>
                    setNewDocRole(e.target.value as 'doctor' | 'dentist' | 'health_pro')
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="doctor">Médico(a)</option>
                  <option value="dentist">Dentista</option>
                  <option value="health_pro">Prof. de Saúde</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Especialidade
                </label>
                <input
                  type="text"
                  value={newDocSpecialty}
                  onChange={(e) => setNewDocSpecialty(e.target.value)}
                  placeholder="Ex: Cardiologia / Ortodontia"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  CRM / CRO & Duração (min)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDocCrm}
                    onChange={(e) => setNewDocCrm(e.target.value)}
                    placeholder="CRM-SP 00000"
                    className="flex-1 min-w-0 px-2.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min={10}
                    max={120}
                    value={newDocDuration}
                    onChange={(e) => setNewDocDuration(Number(e.target.value) || 30)}
                    aria-label="Duração da consulta em minutos"
                    className="w-20 px-2.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Biografia Pública
              </label>
              <textarea
                rows={2}
                value={newDocBio}
                onChange={(e) => setNewDocBio(e.target.value)}
                placeholder="Formação acadêmica, áreas de atuação e experiência clínica..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddDoctorForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 bg-white rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={addingDoctor}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                {addingDoctor ? 'Adicionando...' : 'Adicionar ao Site Público'}
              </button>
            </div>
          </form>
        )}

        {doctors.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl">
            Nenhum profissional cadastrado para exibição no site público. Clique em "Adicionar
            Profissional" acima para incluir membros do corpo clínico.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {doctors.map((doc) => (
              <div
                key={doc.id}
                className="border border-slate-200/80 rounded-xl p-4 space-y-3 bg-slate-50/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-slate-500">ID: {doc.id}</span>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={doc.isPublicDoctor !== false}
                      onChange={(e) =>
                        setDoctors((prev) =>
                          prev.map((d) =>
                            d.id === doc.id ? { ...d, isPublicDoctor: e.target.checked } : d,
                          ),
                        )
                      }
                      className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                    />
                    Exibir no site público
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nome
                    </label>
                    <input
                      type="text"
                      value={doc.name}
                      onChange={(e) =>
                        setDoctors((prev) =>
                          prev.map((d) => (d.id === doc.id ? { ...d, name: e.target.value } : d)),
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Categoria
                    </label>
                    <select
                      value={doc.role}
                      onChange={(e) =>
                        setDoctors((prev) =>
                          prev.map((d) =>
                            d.id === doc.id
                              ? { ...d, role: e.target.value as StaffMember['role'] }
                              : d,
                          ),
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                    >
                      <option value="doctor">Médico(a)</option>
                      <option value="dentist">Dentista</option>
                      <option value="health_pro">Prof. de Saúde</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Especialidade
                    </label>
                    <input
                      type="text"
                      value={doc.specialty || ''}
                      onChange={(e) =>
                        setDoctors((prev) =>
                          prev.map((d) =>
                            d.id === doc.id ? { ...d, specialty: e.target.value } : d,
                          ),
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        CRM / CRO
                      </label>
                      <input
                        type="text"
                        value={doc.crm || ''}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((d) => (d.id === doc.id ? { ...d, crm: e.target.value } : d)),
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Duração (min)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={120}
                        value={doc.consultationDurationMin || 30}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((d) =>
                              d.id === doc.id
                                ? { ...d, consultationDurationMin: Number(e.target.value) || 30 }
                                : d,
                            ),
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Biografia Pública
                  </label>
                  <textarea
                    rows={2}
                    value={doc.bio || ''}
                    onChange={(e) =>
                      setDoctors((prev) =>
                        prev.map((d) => (d.id === doc.id ? { ...d, bio: e.target.value } : d)),
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {confirmDeleteDocId === doc.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleRemovePublicDoctor(doc)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                      >
                        Confirmar remoção
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDocId(null)}
                        className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDocId(doc.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Remover
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={savingDoctorId === doc.id}
                    onClick={() => void handleSaveDoctorProfile(doc)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    {savingDoctorId === doc.id ? 'Salvando...' : 'Atualizar Profissional'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
