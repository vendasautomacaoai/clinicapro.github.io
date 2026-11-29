import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/apiClient.ts';
import type { AuthUser } from '../types.ts';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  needsInitialSetup: boolean;
  statusLoading: boolean;
  refreshAuthStatus: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  setupInitialAdmin: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory (never localStorage or sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);

  const refreshAuthStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await apiFetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as {
          needsInitialSetup?: boolean;
        };
        setNeedsInitialSetup(Boolean(data.needsInitialSetup));
      }
    } catch {
      // ignore transient network check
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Falha na autenticação.');
    }
    setToken(data.token);
    setUser(data.user);
  }, []);

  const setupInitialAdmin = useCallback(async (name: string, email: string, password: string) => {
    const res = await apiFetch('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Não foi possível criar a conta inicial.');
    }
    setNeedsInitialSetup(false);
    setToken(data.token);
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await apiFetch(input, { ...init, headers });
      if (res.status === 401) {
        setToken(null);
        setUser(null);
      }
      return res;
    },
    [token],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        needsInitialSetup,
        statusLoading,
        refreshAuthStatus,
        login,
        setupInitialAdmin,
        logout,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
