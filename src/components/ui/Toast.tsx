import { useEffect, useState } from 'react';
import { X, CheckCircle, AlertCircle, AlertTriangle, Info, Loader2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { cn } from '@/utils/helpers';

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info' | 'loading';
  title: string;
  description?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
  dismissible?: boolean;
}

interface ToastProps {
  toast: Toast;
  onClose: (id: string) => void;
}

const icons = {
  success: <CheckCircle className="h-5 w-5 text-emerald-500" />,
  error: <AlertCircle className="h-5 w-5 text-red-500" />,
  warning: <AlertTriangle className="h-5 w-5 text-amber-500" />,
  info: <Info className="h-5 w-5 text-primary-500" />,
  loading: <Loader2 className="h-5 w-5 text-primary-500 animate-spin" />,
};

const backgrounds = {
  success: 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800',
  error: 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800',
  warning: 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-800',
  info: 'bg-primary-50 dark:bg-primary-900/30 border-primary-200 dark:border-primary-800',
  loading: 'bg-primary-50 dark:bg-primary-900/30 border-primary-200 dark:border-primary-800',
};

function ToastItem({ toast, onClose }: ToastProps) {
  const [visible, setVisible] = useState(true);
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    const duration = toast.duration ?? 5000;
    const interval = setInterval(() => {
      setProgress((p) => Math.max(0, p - (100 / (duration / 50))));
    }, 50);

    const timeout = setTimeout(() => {
      setVisible(false);
      setTimeout(() => onClose(toast.id), 200);
    }, duration);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [toast, onClose]);

  if (!visible) return null;

  return (
    <div
      className={cn(
        'flex items-start gap-3 p-4 rounded-xl border shadow-lg animate-slide-in-right',
        'min-w-[320px] max-w-md',
        backgrounds[toast.type]
      )}
      role="alert"
      aria-live="polite"
    >
      <div className="flex-shrink-0 mt-0.5">{icons[toast.type]}</div>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-wellness-900 dark:text-wellness-100">{toast.title}</p>
        {toast.description && (
          <p className="mt-1 text-sm text-wellness-600 dark:text-wellness-400">{toast.description}</p>
        )}
        {toast.action && (
          <button
            onClick={() => { toast.action?.onClick(); onClose(toast.id); }}
            className="mt-2 text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline"
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button
        onClick={() => onClose(toast.id)}
        className="flex-shrink-0 text-wellness-400 hover:text-wellness-600 dark:hover:text-wellness-200 transition-colors"
        aria-label="Dismiss"
      >
        <X className="h-5 w-5" />
      </button>
      <div
        className="absolute bottom-0 left-0 h-1 rounded-b-xl transition-all duration-50 ease-linear"
        style={{ width: `${progress}%` }}
        aria-hidden="true"
      >
        <div
          className={cn('h-full rounded-b-xl',
            toast.type === 'success' && 'bg-emerald-500',
            toast.type === 'error' && 'bg-red-500',
            toast.type === 'warning' && 'bg-amber-500',
            toast.type === 'info' && 'bg-primary-500',
            toast.type === 'loading' && 'bg-primary-500'
          )}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

export function ToastContainer({ toasts, onClose }: { toasts: Toast[]; onClose: (id: string) => void }) {
  if (toasts.length === 0) return null;

  return createPortal(
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <ToastItem toast={toast} onClose={onClose} />
        </div>
      ))}
    </div>,
    document.body
  );
}