import {
  Activity,
  ClipboardList,
  Menu,
  PhoneCall,
  ReceiptText,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { ConnectionBanner, useOnlineStatus } from '@/components/ConnectionBanner';
import { fetchHealth } from '@/lib/api';

interface NavItem {
  readonly label: string;
  readonly to: string;
  readonly phase: string;
  readonly end?: boolean;
  readonly icon: ComponentType<{ readonly className?: string }>;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Ops Status', to: '/', phase: 'P0', end: true, icon: Activity },
  { label: 'Queue', to: '/queue', phase: 'P2', icon: ClipboardList },
  { label: 'Patients', to: '/patients', phase: 'P2', icon: Users },
  { label: 'Doctor OPD', to: '/doctor', phase: 'P3', icon: Stethoscope },
  { label: 'Billing', to: '/billing', phase: 'P4', icon: ReceiptText },
  { label: 'Audit & Settings', to: '/admin', phase: 'P4', icon: ShieldCheck },
];

const IST_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatIstNow(): string {
  return `${IST_FORMATTER.format(new Date())} IST`;
}

export interface ApiConnectivityContext {
  readonly apiReachable: boolean | null;
  readonly apiError: string | null;
  readonly recheckConnectivity: () => void;
}

export function WorkbenchLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [istClock, setIstClock] = useState<string>(formatIstNow);
  const [apiReachable, setApiReachable] = useState<boolean | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isOnline = useOnlineStatus();

  const hospitalName = useMemo(() => {
    const envName = import.meta.env.VITE_HOSPITAL_NAME?.trim();
    return envName && envName.length > 0 ? envName : 'VitalCare Hospital';
  }, []);

  const emergencyHotline = useMemo(() => {
    const envHotline = import.meta.env.VITE_EMERGENCY_HOTLINE?.trim();
    if (!envHotline || envHotline === '108') {
      return '108 / 112';
    }
    return `${envHotline} / 112`;
  }, []);

  const checkApiReachability = useCallback(async () => {
    try {
      await fetchHealth();
      setApiReachable(true);
      setApiError(null);
    } catch (error: unknown) {
      setApiReachable(false);
      setApiError(error instanceof Error ? error.message : 'Health check failed.');
    }
  }, []);

  useEffect(() => {
    void checkApiReachability();
  }, [checkApiReachability]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIstClock(formatIstNow());
    }, 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable === true;

      if (event.key === '/' && !isEditable && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (event.key === 'Escape') {
        if (sidebarOpen) {
          setSidebarOpen(false);
        }
        if (document.activeElement === searchInputRef.current || searchValue.length > 0) {
          setSearchValue('');
          searchInputRef.current?.blur();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchValue, sidebarOpen]);

  const statusDotClass = !isOnline
    ? 'bg-rose-600'
    : apiReachable === true
      ? 'bg-emerald-600'
      : apiReachable === false
        ? 'bg-amber-500'
        : 'bg-slate-400';

  const statusLabel = !isOnline
    ? 'Offline'
    : apiReachable === true
      ? 'API Connected'
      : apiReachable === false
        ? 'API Unreachable'
        : 'Checking API';

  const outletContext: ApiConnectivityContext = {
    apiReachable,
    apiError,
    recheckConnectivity: () => {
      void checkApiReachability();
    },
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen ? (
        <div
          className="no-print fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Slim left sidebar (220px desktop) */}
      <aside
        aria-label="Primary navigation"
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-[220px] shrink-0 flex-col border-r border-slate-200 bg-white lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-[#0f766e] text-xs font-bold text-white">
              +
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold text-slate-900">VitalCare OPD</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">v2 Workbench</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 p-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border border-teal-200 bg-teal-50 text-[#0f766e]'
                      : 'border border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    item.phase === 'P0'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.phase}
                </span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 text-[11px] text-slate-500">
          <div className="font-medium text-slate-700">Phase 0 Shell</div>
          <div className="mt-0.5 tabular-nums">Auth/RBAC gated in Phase 1.</div>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (48px) */}
        <header className="no-print sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 lg:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="truncate text-sm font-semibold text-slate-900">{hospitalName}</span>
          </div>

          <div className="hidden max-w-md flex-1 md:block">
            <label htmlFor="global-workbench-search" className="sr-only">
              Search UHID, phone number, or receipt number
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="global-workbench-search"
                type="search"
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder="Search UHID / +91 phone / receipt..."
                className="w-full rounded-md border border-slate-300 bg-slate-50 py-1 pr-9 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/20"
              />
              <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-slate-300 bg-white px-1 text-[10px] font-medium text-slate-500">
                /
              </kbd>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden text-xs font-medium text-slate-600 tabular-nums sm:inline">{istClock}</span>
            <span
              className="op-badge-rose tabular-nums"
              title="Emergency care hotline — no simulated dispatch"
            >
              <PhoneCall className="h-3 w-3 shrink-0" aria-hidden="true" />
              ER: {emergencyHotline}
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              title={statusLabel}
            >
              <span className={`h-2 w-2 rounded-full ${statusDotClass}`} aria-hidden="true" />
              <span className="hidden xl:inline">{statusLabel}</span>
            </span>
          </div>
        </header>

        <ConnectionBanner
          apiUnreachable={apiReachable === false}
          apiMessage={apiError}
          onRetry={() => {
            void checkApiReachability();
          }}
        />

        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet context={outletContext} />
          </div>
        </main>
      </div>
    </div>
  );
}
