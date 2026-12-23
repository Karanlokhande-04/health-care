import { useEffect, useState } from 'react';
import { Download, X, Smartphone } from 'lucide-react';
import { usePWA } from '@/hooks/usePWA';
import { useToast } from '@/context/ToastContext';

export function PWAInstallPrompt() {
  const { isInstallable, isInstalled, install } = usePWA();
  const { showToast } = useToast();
  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const dismissedPrompt = localStorage.getItem('pwa-install-dismissed');
    if (dismissedPrompt) {
      const dismissedTime = parseInt(dismissedPrompt, 10);
      if (Date.now() - dismissedTime < 7 * 24 * 60 * 60 * 1000) {
        setDismissed(true);
      }
    }
  }, []);

  if (!mounted || !isInstallable || isInstalled || dismissed) return null;

  const handleInstall = async () => {
    const success = await install();
    if (success) {
      showToast({
        title: 'App installed!',
        description: 'VitalCare is now available on your home screen.',
        type: 'success',
      });
    }
    setDismissed(true);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  const handleDismiss = () => {
    setDismissed(true);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  return (
    <div
      className="fixed bottom-5 left-5 right-5 md:left-auto md:right-5 md:w-80 z-40 animate-slide-up no-print"
      role="dialog"
      aria-label="Install app prompt"
    >
      <div className="card-surface flex items-start gap-3 p-4 shadow-2xl border-teal-200/50 dark:border-teal-800/50">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">Install VitalCare</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Add to home screen for instant access to appointments, labs & telehealth.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleInstall}
            className="btn-primary !px-3 !py-1.5 !text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function PWAUpdatePrompt() {
  const { updateAvailable, update } = usePWA();
  const { showToast } = useToast();

  if (!updateAvailable) return null;

  const handleUpdate = async () => {
    await update();
    showToast({
      title: 'App updated',
      description: 'Reloading with the latest version…',
      type: 'success',
    });
  };

  return (
    <div className="fixed bottom-5 left-5 right-5 md:left-auto md:right-5 md:w-80 z-40 animate-slide-up no-print">
      <div className="card-surface flex items-center justify-between gap-3 p-4 shadow-2xl border-amber-200/50 dark:border-amber-800/50">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            <Download className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Update Available</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">A new version of VitalCare is ready.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleUpdate}
          className="btn-primary !px-3 !py-1.5 !text-xs shrink-0"
        >
          Refresh
        </button>
      </div>
    </div>
  );
}