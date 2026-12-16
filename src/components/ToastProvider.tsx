import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, Bell, Flame, X } from 'lucide-react';

export type ToastTone = 'accent' | 'bronze' | 'critical';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  pushToast: (title: string, description?: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastTone = 'accent') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-20 lg:top-36 right-4 left-4 sm:left-auto sm:w-96 z-[60] flex flex-col gap-2.5 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const toneColor =
              toast.tone === 'bronze'
                ? 'text-[#D9A773]'
                : toast.tone === 'critical'
                  ? 'text-[#E11D48]'
                  : 'text-[#FF4D2A]';

            const Icon =
              toast.tone === 'bronze' ? Award : toast.tone === 'critical' ? Flame : Bell;

            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: -12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-auto bg-[#171619]/95 backdrop-blur-md border border-[#2A282D] rounded-xl px-4 py-3.5 shadow-2xl flex items-start gap-3 min-w-0"
              >
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${toneColor}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#F4EFE6] truncate">{toast.title}</p>
                  {toast.description && (
                    <p className="text-xs text-[#8E8985] mt-0.5 line-clamp-2 break-words">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Fechar notificação"
                  className="text-[#8E8985] hover:text-[#F4EFE6] p-1 -m-1 shrink-0 transition-colors"
                >
                  <X className="w-4 h-4 shrink-0" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
