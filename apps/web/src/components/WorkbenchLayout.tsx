import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  ClipboardList,
  LogOut,
  Menu,
  PhoneCall,
  Receipt,
  Search,
  Settings,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { ConnectionBanner } from './ConnectionBanner';
import { useAuth } from '@/context/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Activity;
  roles?: Array<'ADMIN' | 'RECEPTION' | 'DOCTOR'>;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/queue', label: 'OPD Queue', icon: ClipboardList },
  { to: '/patients', label: 'Patients', icon: Users },
  { to: '/doctor', label: 'Doctor OPD', icon: Stethoscope, roles: ['DOCTOR', 'ADMIN'] },
  { to: '/billing', label: 'Billing', icon: Receipt, roles: ['RECEPTION', 'ADMIN'] },
  { to: '/admin', label: 'Admin & Audit', icon: Settings },
  { to: '/status', label: 'Ops Status', icon: Activity },
];

export function WorkbenchLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const searchRef = useRef<HTMLInputElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [istClock, setIstClock] = useState('');

  useEffect(() => {
    const updateClock = () => {
      setIstClock(
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date())
      );
    };
    updateClock();
    const id = setInterval(updateClock, 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'SELECT') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSidebarOpen(false);
        if (document.activeElement === searchRef.current) searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    if (!q) return;
    navigate(`/patients?q=${encodeURIComponent(q)}`);
    setSidebarOpen(false);
  };

  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || !user || item.roles.includes(user.role));

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-30 flex w-[220px] flex-col border-r border-slate-200 bg-white transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-teal-700 text-xs font-bold text-white">+</span>
            <div className="leading-tight">
              <p className="text-xs font-bold text-slate-900">VitalCare OPD</p>
              <p className="text-[10px] text-slate-500">v2 Operations</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 md:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 p-2">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded px-2.5 py-2 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-teal-800 border-l-2 border-teal-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {user && (
          <div className="border-t border-slate-200 p-2.5">
            <p className="truncate text-xs font-semibold text-slate-900">{user.fullName}</p>
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">{user.role}</p>
            <button
              type="button"
              onClick={() => {
                void logout().then(() => navigate('/login'));
              }}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch / Sign Out
            </button>
          </div>
        )}
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-slate-900/30 md:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-10 flex h-12 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-4">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <form onSubmit={handleGlobalSearch} className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchRef}
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search UHID / +91 phone / name  (Press /)"
                className="w-full rounded border border-slate-200 bg-slate-50 py-1 pl-8 pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="hidden tabular-nums text-slate-500 sm:inline">{istClock} IST</span>
            <a
              href="tel:108"
              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
            >
              <PhoneCall className="h-3 w-3" />
              ER: 108 / 112
            </a>
          </div>
        </header>

        <ConnectionBanner />

        <main className="flex-1 p-3 sm:p-5">{children}</main>
      </div>
    </div>
  );
}
