import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/apiClient.ts';
import { applyClinicTheme } from '../lib/theme.ts';

interface StaffLoginViewProps {
  onBackToPublic: () => void;
}

export function StaffLoginView({ onBackToPublic }: StaffLoginViewProps) {
  const { needsInitialSetup, statusLoading, login, setupInitialAdmin } = useAuth();

  const [brandName, setBrandName] = useState('ClínicaPro');
  const [logoUrl, setLogoUrl] = useState('');
  const [setupName, setSetupName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
        setBrandName(resolved);
        applyClinicTheme(data.siteConfig?.primaryColor, data.siteConfig?.secondaryColor);
        if (data.siteConfig?.logoUrl) setLogoUrl(data.siteConfig.logoUrl);
        document.title = `${resolved} — Acesso Administrativo`;
      })
      .catch(() => {
        // Fallback to default brand name silently
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (needsInitialSetup) {
        await setupInitialAdmin(setupName, email, password);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autenticar.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50/70 flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={onBackToPublic}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 py-2 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Voltar ao site público
        </button>
      </div>

      <main className="max-w-md w-full mx-auto my-8 bg-white border border-slate-200/80 rounded-2xl p-8 sm:p-10">
        <div className="mb-7">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={brandName}
              className="h-9 w-auto max-w-[140px] object-contain mb-3"
            />
          )}
          <p className="text-xs font-semibold text-[#0EA5E9] mb-1.5">
            {brandName} · Acesso Restrito
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {needsInitialSetup ? 'Configurar Primeiro Acesso' : 'Painel Administrativo'}
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            {needsInitialSetup
              ? 'Crie a conta do administrador principal para começar a gerenciar a clínica.'
              : 'Acesso exclusivo para equipe autorizada gerenciar agendamentos, pacientes, equipe, conteúdo do site e prontuários eletrônicos.'}
          </p>
        </div>

        {statusLoading ? (
          <div className="space-y-3 py-4" aria-busy="true">
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {needsInitialSetup && (
              <div>
                <label htmlFor="setup-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nome Completo *
                </label>
                <input
                  id="setup-name"
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="Dr(a). Nome Completo"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-[#0EA5E9]"
                />
              </div>
            )}

            <div>
              <label htmlFor="staff-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Login ou E-mail *
              </label>
              <input
                id="staff-email"
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin ou nome@clinicapro.com.br"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-[#0EA5E9]"
              />
            </div>

            <div>
              <label htmlFor="staff-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                {needsInitialSetup ? 'Senha (mín. 6 caracteres) *' : 'Senha *'}
              </label>
              <input
                id="staff-password"
                type="password"
                required
                minLength={needsInitialSetup ? 6 : undefined}
                autoComplete={needsInitialSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-[#0EA5E9]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {needsInitialSetup ? (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              ) : (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              )}
              {submitting
                ? 'Verificando...'
                : needsInitialSetup
                  ? 'Criar Administrador e Entrar'
                  : 'Entrar no Painel'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
          <p>
            Acesso monitorado e auditado conforme LGPD e regras de sigilo profissional.
          </p>
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto text-center text-xs text-slate-500 space-y-1">
        <p>{brandName} · Proteção de dados clínicos conforme LGPD e sigilo profissional.</p>
        <p>
          © {new Date().getFullYear()} · Sistema desenvolvido por{' '}
          <span className="font-semibold text-slate-700 tracking-tight">Synapse Automação</span>
        </p>
      </footer>
    </div>
  );
}
