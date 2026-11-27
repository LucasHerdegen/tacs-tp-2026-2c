import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { ToastContext, type ToastInput, type ToastType } from './toastContext';

interface ToastItem extends ToastInput {
  id: string;
  durationMs: number;
}

const DEFAULT_DURATION_MS = 5000;

const TOAST_STYLES: Record<
  ToastType,
  {
    container: string;
    icon: React.ReactNode;
    title: string;
  }
> = {
  success: {
    container: 'bg-white border-emerald-200 shadow-lg shadow-slate-900/5',
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />,
    title: 'text-slate-900',
  },
  error: {
    container: 'bg-white border-rose-200 shadow-lg shadow-slate-900/5',
    icon: <XCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />,
    title: 'text-slate-900',
  },
  warning: {
    container: 'bg-white border-amber-200 shadow-lg shadow-slate-900/5',
    icon: <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />,
    title: 'text-slate-900',
  },
  info: {
    container: 'bg-white border-indigo-200 shadow-lg shadow-slate-900/5',
    icon: <Info className="h-5 w-5 text-indigo-600 shrink-0" aria-hidden="true" />,
    title: 'text-slate-900',
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const stackRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<Map<string, number>>(new Map());
  const pausedRef = useRef(false);

  const supportsPopover =
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover');

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, durationMs: number) => {
      const existing = timersRef.current.get(id);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      if (pausedRef.current || durationMs <= 0) return;

      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  const pauseTimers = useCallback(() => {
    pausedRef.current = true;
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current.clear();
  }, []);

  const resumeTimers = useCallback(
    (currentToasts: ToastItem[]) => {
      pausedRef.current = false;
      currentToasts.forEach((toast) => {
        scheduleDismiss(toast.id, toast.durationMs);
      });
    },
    [scheduleDismiss],
  );

  const showToast = useCallback(
    ({ type, title, description, durationMs = DEFAULT_DURATION_MS }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const next: ToastItem = { id, type, title, description, durationMs };

      setToasts((prev) => [...prev.slice(-3), next]);
      setLiveAnnouncement(description ? `${title}. ${description}` : title);
      scheduleDismiss(id, durationMs);
    },
    [scheduleDismiss],
  );

  useEffect(() => {
    const el = stackRef.current;
    if (!el || !supportsPopover) return;

    el.setAttribute('popover', 'manual');
    const popoverEl = el as HTMLDivElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    };

    try {
      if (toasts.length > 0) {
        if (!el.matches(':popover-open')) {
          popoverEl.showPopover?.();
        }
      } else if (el.matches(':popover-open')) {
        popoverEl.hidePopover?.();
      }
    } catch {
      // Fallback silencioso si el entorno restringe showPopover
    }
  }, [supportsPopover, toasts.length]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      <p className="sr-only">Anuncios del sistema</p>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <div
        ref={stackRef}
        role="region"
        aria-label="Notificaciones del sistema"
        onMouseEnter={pauseTimers}
        onMouseLeave={() => resumeTimers(toasts)}
        onFocus={pauseTimers}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            resumeTimers(toasts);
          }
        }}
        className={
          supportsPopover
            ? 'ui-toast-stack'
            : 'fixed bottom-4 right-4 z-[9999] flex flex-col gap-2.5 w-96 max-w-[calc(100vw-2rem)] pointer-events-none'
        }
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type];
          return (
            <div
              key={toast.id}
              className={`ui-toast-card pointer-events-auto rounded-xl border p-3.5 flex items-start gap-3 ${style.container}`}
            >
              <div className="mt-0.5">{style.icon}</div>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${style.title}`}>{toast.title}</p>
                {toast.description && (
                  <p className="text-xs text-slate-600 mt-0.5">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Cerrar notificación"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0 transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
