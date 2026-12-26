import { RefreshCw, ServerOff, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface ConnectionBannerProps {
  readonly apiUnreachable?: boolean;
  readonly apiMessage?: string | null;
  readonly onRetry?: () => void;
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = (): void => setIsOnline(true);
    const handleOffline = (): void => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function ConnectionBanner({ apiUnreachable = false, apiMessage = null, onRetry }: ConnectionBannerProps) {
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <div
        role="alert"
        className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-900"
      >
        <div className="flex items-center gap-2 font-medium">
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-700" aria-hidden="true" />
          <span>No internet connection detected. Switch to hospital hotspot backup before submitting registrations or receipts.</span>
        </div>
        <span className="op-badge-rose">OFFLINE</span>
      </div>
    );
  }

  if (apiUnreachable) {
    return (
      <div
        role="status"
        className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900"
      >
        <div className="flex items-center gap-2">
          <ServerOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            <strong className="font-semibold">API unreachable:</strong>{' '}
            {apiMessage ?? 'Could not connect to the backend server.'}
          </span>
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        ) : (
          <span className="op-badge-amber">DEGRADED</span>
        )}
      </div>
    );
  }

  return null;
}
