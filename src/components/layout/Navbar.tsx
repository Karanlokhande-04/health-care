import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PhoneCall,
  Siren,
  Sun,
  X,
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/context/AuthContext';
import { useClinic } from '@/context/ClinicContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/helpers';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
  { to: '/doctors', label: 'Doctors' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();
  const { notifications, unreadCount, markAllNotificationsRead, markNotificationRead, activeDispatch } = useClinic();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setUserOpen(false);
    showToast({ title: 'Signed out', description: 'You have been safely signed out.', type: 'info' });
    navigate('/');
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full transition-all duration-200 no-print',
        scrolled
          ? 'border-b border-wellness-200/80 bg-white/85 shadow-sm backdrop-blur-xl dark:border-wellness-800/80 dark:bg-wellness-950/85'
          : 'border-b border-wellness-200/50 bg-white/70 backdrop-blur-lg dark:border-wellness-800/50 dark:bg-wellness-950/70'
      )}
    >
      {/* Active Emergency Banner */}
      {activeDispatch && (
        <Link
          to="/services/emergency-care"
          className="flex items-center justify-center gap-2 bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
        >
          <Siren className="h-3.5 w-3.5 animate-pulse" />
          <span>
            Active Dispatch {activeDispatch.reference}: Unit {activeDispatch.unitNumber} is{' '}
            <strong className="uppercase">{activeDispatch.stage.replace('-', ' ')}</strong> • ETA {activeDispatch.etaMinutes} min
          </span>
        </Link>
      )}

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo />

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-300'
                    : 'text-wellness-600 hover:bg-wellness-100 hover:text-wellness-900 dark:text-wellness-300 dark:hover:bg-wellness-800/70 dark:hover:text-white'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Emergency quick pill */}
          <Link
            to="/services/emergency-care"
            className="hidden items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-600/20 transition-colors hover:bg-red-100 sm:inline-flex dark:bg-red-950/60 dark:text-red-300 dark:ring-red-500/30 dark:hover:bg-red-950"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600 dark:bg-red-400" />
            24/7 ER
          </Link>

          {/* Theme Toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="h-9 w-9 p-0"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifications"
              className="h-9 w-9 p-0 relative"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white shadow-sm">
                  {unreadCount}
                </span>
              )}
            </Button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-wellness-200 bg-white shadow-2xl dark:border-wellness-800 dark:bg-wellness-900">
                <div className="flex items-center justify-between border-b border-wellness-200 px-4 py-3 dark:border-wellness-700">
                  <span className="text-sm font-bold text-wellness-900 dark:text-white">
                    Notifications ({unreadCount} new)
                  </span>
                  {unreadCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={markAllNotificationsRead}
                      className="text-xs"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all
                    </Button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-wellness-200 dark:divide-wellness-700">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-center text-xs text-wellness-500">All caught up!</p>
                  ) : (
                    notifications.slice(0, 6).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.link) navigate(n.link);
                        }}
                        className={cn(
                          'flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-wellness-50 dark:hover:bg-wellness-800/60 cursor-pointer',
                          !n.read ? 'bg-primary-50/40 dark:bg-primary-950/20' : ''
                        )}
                      >
                        <span
                          className={cn(
                            'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                            !n.read ? 'bg-primary-600' : 'bg-wellness-300 dark:bg-wellness-600'
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-wellness-900 dark:text-white">
                            {n.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-wellness-500 dark:text-wellness-400">
                            {n.message}
                          </p>
                          <p className="mt-1 text-[11px] text-wellness-400">{n.createdAt}</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Auth / Portal controls */}
          {isAuthenticated && user ? (
            <div className="relative hidden sm:block" ref={userRef}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setUserOpen((o) => !o)}
                className="gap-2 py-1 pl-1 pr-2.5"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-primary-600 to-emerald-700 text-xs font-bold text-white">
                  {user.avatarInitials}
                </span>
                <span className="max-w-24 truncate text-xs font-semibold">
                  {user.fullName.split(' ')[0]}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-wellness-400" />
              </Button>

              {userOpen && (
                <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-wellness-200 bg-white p-1.5 shadow-2xl dark:border-wellness-800 dark:bg-wellness-900">
                  <div className="border-b border-wellness-200 px-3 py-2 dark:border-wellness-800">
                    <p className="truncate text-xs font-bold text-wellness-900 dark:text-white">{user.fullName}</p>
                    <p className="truncate text-[11px] text-wellness-500">{user.email}</p>
                  </div>
                  <Link
                    to="/portal"
                    onClick={() => setUserOpen(false)}
                    className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-wellness-700 hover:bg-wellness-100 dark:text-wellness-200 dark:hover:bg-wellness-800"
                  >
                    <LayoutDashboard className="h-4 w-4 text-primary-600" />
                    Patient Portal
                  </Link>
                  <Link
                    to="/appointments"
                    onClick={() => setUserOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-wellness-700 hover:bg-wellness-100 dark:text-wellness-200 dark:hover:bg-wellness-800"
                  >
                    <Calendar className="h-4 w-4 text-primary-600" />
                    Book Appointment
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleLogout}
                    className="mt-1 w-full justify-start text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    leftIcon={<LogOut className="h-4 w-4" />}
                  >
                    Sign out
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/login"
                className="rounded-xl px-3 py-2 text-sm font-semibold text-wellness-700 transition-colors hover:bg-wellness-100 dark:text-wellness-200 dark:hover:bg-wellness-800"
              >
                Sign in
              </Link>
              <Link to="/appointments" className="btn-primary !px-4 !py-2 !text-xs">
                <Calendar className="h-3.5 w-3.5" />
                Book Visit
              </Link>
            </div>
          )}

          {/* Book button when logged in */}
          {isAuthenticated && (
            <Link to="/appointments" className="btn-primary hidden !px-3.5 !py-2 !text-xs md:inline-flex">
              <Calendar className="h-3.5 w-3.5" />
              Book
            </Link>
          )}

          {/* Mobile Drawer Trigger */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle menu"
            className="h-9 w-9 p-0 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-wellness-200 bg-white px-4 pb-5 pt-3 shadow-xl lg:hidden dark:border-wellness-800 dark:bg-wellness-950">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-4 py-2.5 text-sm font-medium',
                    isActive
                      ? 'bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-300'
                      : 'text-wellness-700 hover:bg-wellness-100 dark:text-wellness-200 dark:hover:bg-wellness-800'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            <NavLink
              to="/portal"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'rounded-xl px-4 py-2.5 text-sm font-medium',
                  isActive
                    ? 'bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-300'
                    : 'text-wellness-700 hover:bg-wellness-100 dark:text-wellness-200 dark:hover:bg-wellness-800'
                )
              }
            >
              Patient Portal
            </NavLink>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-wellness-200 pt-4 dark:border-wellness-800">
            <Link to="/appointments" onClick={() => setMobileOpen(false)} className="btn-primary !text-xs">
              <Calendar className="h-3.5 w-3.5" />
              Book Visit
            </Link>
            <Link
              to="/services/emergency-care"
              onClick={() => setMobileOpen(false)}
              className="btn-danger !text-xs"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              24/7 Emergency
            </Link>
          </div>
          {!isAuthenticated ? (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary !text-xs">
                Sign in
              </Link>
              <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-secondary !text-xs">
                Create Account
              </Link>
            </div>
          ) : (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setMobileOpen(false);
                handleLogout();
              }}
              className="mt-2 w-full"
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign out ({user?.fullName.split(' ')[0]})
            </Button>
          )}
        </div>
      )}
    </header>
  );
}