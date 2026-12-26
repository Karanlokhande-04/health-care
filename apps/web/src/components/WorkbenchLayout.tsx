import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  ClipboardList,
  LogOut,
  Menu,
  Monitor,
  PhoneCall,
  Receipt,
  Search,
  Settings,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { CommandPalette } from './CommandPalette';
import { ConnectionBanner } from './ConnectionBanner';
import { useAuth } from '@/context/AuthContext';
import { opdApi } from '@/lib/api';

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
  { to: '/board', label: 'TV Display', icon: Monitor },
  { to: '/admin', label: 'Admin & Audit', icon: Settings },
  { to: '/status', label: 'Ops Status', icon: Activity },
];

export function WorkbenchLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const searchRef = useRef<HTMLInputElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [istClock, setIstClock] = useState('');
  const [clinicName, setClinicName] = useState('VitalCare OPD');
  const [erHotline, setErHotline] = useState('108');

  useEffect(() => {
    if (!user) return;
    void opdApi.settings
      .get()
      .then((s) => {
        if (s.name) setClinicName(s.name);
        if (s.erHotline) setErHotline(s.erHotline);
      })
      .catch(() => {});
  }, [user]);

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
        }).format(new Date()),
      );
    };
    updateClock();
    const id = setInterval(updateClock, 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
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

  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || !user || item.roles.includes(user.role)).map((item) =>
    item.to === '/admin' && user && user.role !== 'ADMIN' ? { ...item, label: 'My Security' } : item,
  );

  return (
    <div className="flex min-h-screen bg-[#f5f2ec] text-[#17201e]">
      {/* Architectural Deep Pine Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-30 flex w-[232px] flex-col border-r border-[#1f443e] bg-[#0f2a26] text-[#f3efe6] transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#1f443e] px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#d97706] text-base font-extrabold text-[#0f2a26]">
              +
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[13px] font-bold tracking-tight text-white">{clinicName}</p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#8cb0a8]">OPD Workbench</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-[#b8cec9] hover:bg-[#1a3e38] md:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#1a433d] text-white border-l-2 border-[#f59e0b] pl-[10px]'
                      : 'text-[#c2d4cf] hover:bg-[#163631] hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0 opacity-85" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {user && (
          <div className="border-t border-[#1f443e] p-3">
            <div className="mb-2.5 flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1f4b44] text-xs font-bold text-[#f6cf7f]">
                {user.fullName
                  .split(' ')
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8cb0a8]">
                  {user.role}
                  {user.mfaEnabled ? ' • MFA' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void logout().then(() => navigate('/login'));
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#2b5b53] bg-[#14332e] px-2.5 py-1.5 text-xs font-medium text-[#e4efe9] hover:bg-[#1c453e]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch / Sign Out
            </button>
          </div>
        )}
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-[#0a1a18]/50 md:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-[#ded9ce] bg-[#faf8f4]/95 px-3 backdrop-blur-sm sm:px-5">
          <div className="flex flex-1 items-center gap-2 max-w-lg">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md p-1.5 text-[#33403c] hover:bg-[#ece7dc] md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <form onSubmit={handleGlobalSearch} className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6e7975]" />
              <input
                ref={searchRef}
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search UHID / +91 phone / name  (Press /)"
                className="w-full rounded-md border border-[#d6d0c4] bg-white py-1.5 pl-8 pr-2 text-xs text-[#17201e] placeholder:text-[#868f8b] focus:border-[#0f5c52] focus:outline-none focus:ring-2 focus:ring-[#0f5c52]/15"
              />
            </form>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#d6d0c4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3f4a46] hover:bg-[#f0ece3]"
              title="Open Command Palette"
            >
              <span>Jump</span>
              <kbd className="op-kbd">Ctrl K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="hidden font-mono text-[11px] tabular-nums text-[#58635f] sm:inline">
              {istClock} IST
            </span>
            <a
              href={`tel:${erHotline}`}
              className="inline-flex items-center gap-1 rounded-md border border-[#f2b8b5] bg-[#fef0ee] px-2.5 py-1 text-[11px] font-bold text-[#912018] hover:bg-[#fbe2df]"
            >
              <PhoneCall className="h-3 w-3" />
              ER: {erHotline} / 112
            </a>
          </div>
        </header>

        <ConnectionBanner />

        <main className="flex-1 p-3 sm:p-5">{children}</main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
