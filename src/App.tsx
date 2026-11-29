/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { AdminPortalView } from './components/AdminPortalView.tsx';
import { PatientPortalView } from './components/PatientPortalView.tsx';
import { PublicClinicView } from './components/PublicClinicView.tsx';
import { StaffLoginView } from './components/StaffLoginView.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { navigateTo, stripBasePath } from './lib/apiClient.ts';

function resolveRoutePath(): string {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/')) {
    return hash;
  }
  return stripBasePath(window.location.pathname);
}

function isRestrictedPortalPath(pathname: string): boolean {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return (
    normalized === '/paineladmin' ||
    normalized.startsWith('/paineladmin/') ||
    normalized === '/admin' ||
    normalized.startsWith('/admin/') ||
    normalized === '/painel' ||
    normalized.startsWith('/painel/')
  );
}

function isPatientPortalPath(pathname: string): boolean {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return normalized === '/portal' || normalized.startsWith('/portal/');
}

function ClinicaProRouter() {
  const { user } = useAuth();
  const [pathname, setPathname] = useState(resolveRoutePath);

  useEffect(() => {
    const onRouteChange = () => {
      setPathname(resolveRoutePath());
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  function handleBackToPublic() {
    navigateTo('/');
  }

  if (isRestrictedPortalPath(pathname)) {
    if (!user) {
      return <StaffLoginView onBackToPublic={handleBackToPublic} />;
    }
    return <AdminPortalView onBackToPublic={handleBackToPublic} />;
  }

  if (isPatientPortalPath(pathname)) {
    return <PatientPortalView onBackToPublic={handleBackToPublic} />;
  }

  return <PublicClinicView />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ClinicaProRouter />
      </AuthProvider>
    </ToastProvider>
  );
}
