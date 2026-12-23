import { createContext, useContext, type ReactNode } from 'react';
import { ToastContainer, type Toast } from '@/components/ui/Toast';
import { useUIStore } from '@/stores/uiStore';

interface ToastContextValue {
  showToast: (toast: Omit<Toast, 'id'>) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { toasts, addToast, removeToast } = useUIStore();

  const showToast = (toast: Omit<Toast, 'id'>): string => {
    return addToast(toast);
  };

  const dismissToast = (id: string): void => {
    removeToast(id);
  };

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <ToastContainer toasts={toasts} onClose={dismissToast} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}