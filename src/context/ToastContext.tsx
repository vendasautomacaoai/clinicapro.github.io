import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastInput {
  type?: ToastVariant;
  title: string;
  message?: string;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'type' | 'title'>> {
  id: string;
  message?: string;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; iconColor: string; bar: string }
> = {
  success: {
    border: 'border-emerald-200',
    iconColor: 'text-emerald-600',
    bar: 'bg-emerald-500',
  },
  error: {
    border: 'border-red-200',
    iconColor: 'text-red-600',
    bar: 'bg-red-500',
  },
  warning: {
    border: 'border-amber-200',
    iconColor: 'text-amber-600',
    bar: 'bg-amber-500',
  },
  info: {
    border: 'border-sky-200',
    iconColor: 'text-[#0EA5E9]',
    bar: 'bg-[#0EA5E9]',
  },
};

function ToastIcon({ type, className }: { type: ToastVariant; className: string }) {
  if (type === 'success') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (type === 'error') return <AlertCircle className={className} aria-hidden="true" />;
  if (type === 'warning') return <AlertTriangle className={className} aria-hidden="true" />;
  return <Info className={className} aria-hidden="true" />;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type = 'info', title, message, durationMs = 4200 }: ToastInput) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);

      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (title, message) => showToast({ type: 'success', title, message }),
      error: (title, message) => showToast({ type: 'error', title, message, durationMs: 5500 }),
      info: (title, message) => showToast({ type: 'info', title, message }),
      warning: (title, message) => showToast({ type: 'warning', title, message, durationMs: 5000 }),
    }),
    [showToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notificações do sistema"
        className="no-print fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[70] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((t) => {
          const style = VARIANT_STYLES[t.type];
          return (
            <div
              key={t.id}
              role={t.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto relative overflow-hidden bg-white border ${style.border} rounded-xl shadow-lg p-3.5 pr-9 flex items-start gap-3 transition-all duration-200`}
            >
              <span
                className={`absolute left-0 top-0 bottom-0 w-1 ${style.bar}`}
                aria-hidden="true"
              />
              <ToastIcon type={t.type} className={`w-5 h-5 shrink-0 mt-0.5 ${style.iconColor}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 leading-snug">{t.title}</p>
                {t.message && (
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{t.message}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Fechar notificação"
                className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
