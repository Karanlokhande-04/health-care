import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  LayoutDashboard,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Pill,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
  Video,
  VideoOff,
  Bell,
  TrendingUp,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { DOCTORS, VITAL_TRENDS } from '@/data/seedData';
import type { Appointment, LabRecord } from '@/types/healthcare';
import { downloadCalendarInvite, formatCurrency, formatDateReadable, getTodayISO } from '@/utils/helpers';
import {
  useAppointments,
  usePrescriptions,
  useLabRecords,
  useNotifications,
  useCreateAppointment,
  useCancelAppointment,
  useRescheduleAppointment,
  useRequestRefill,
  useTriggerEmergencyDispatch,
} from '@/api/hooks';

type TabKey = 'overview' | 'appointments' | 'prescriptions' | 'records' | 'profile';
type ChartMetric = 'wellnessScore' | 'systolic' | 'heartRate' | 'sleepHours';

const CHART_CONFIG: Record<ChartMetric, { label: string; color: string; unit: string }> = {
  wellnessScore: { label: 'Wellness Score', color: '#0f766e', unit: '/100' },
  systolic: { label: 'Systolic BP', color: '#e11d48', unit: 'mmHg' },
  heartRate: { label: 'Resting HR', color: '#4f46e5', unit: 'bpm' },
  sleepHours: { label: 'Avg Sleep', color: '#0284c7', unit: 'hrs' },
};

function KPISkeleton() {
  return (
    <div className="card-elevated p-5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-4 w-24 skeleton bg-slate-200 dark:bg-slate-700" />
        <div className="h-9 w-9 skeleton bg-slate-200 dark:bg-slate-700 rounded-xl" />
      </div>
      <div className="mt-3 h-8 w-32 skeleton bg-slate-200 dark:bg-slate-700" />
      <div className="mt-0.5 h-3 w-40 skeleton bg-slate-200 dark:bg-slate-700" />
    </div>
  );
}

function AppointmentSkeleton() {
  return (
    <div className="card-elevated flex flex-col gap-4 p-6 lg:flex-row lg:items-center lg:justify-between animate-pulse">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-5 w-20 skeleton bg-slate-200 dark:bg-slate-700 rounded-full" />
          <div className="h-4 w-16 skeleton bg-slate-200 dark:bg-slate-700 rounded-full" />
          <div className="h-5 w-24 skeleton bg-slate-200 dark:bg-slate-700 rounded-full" />
        </div>
        <div className="mt-2 h-6 w-48 skeleton bg-slate-200 dark:bg-slate-700" />
        <div className="mt-1 h-4 w-40 skeleton bg-slate-200 dark:bg-slate-700" />
        <div className="mt-1 h-3 w-56 skeleton bg-slate-200 dark:bg-slate-700" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="h-8 w-24 skeleton bg-slate-200 dark:bg-slate-700 rounded-xl" />
        <div className="h-8 w-20 skeleton bg-slate-200 dark:bg-slate-700 rounded-xl" />
        <div className="h-8 w-24 skeleton bg-slate-200 dark:bg-slate-700 rounded-xl" />
        <div className="h-8 w-16 skeleton bg-slate-200 dark:bg-slate-700 rounded-xl" />
      </div>
    </div>
  );
}

function PrescriptionSkeleton() {
  return (
    <div className="card-elevated flex flex-col p-6 animate-pulse">
      <div className="flex items-start justify-between gap-2">
        <div className="h-10 w-10 skeleton bg-slate-200 dark:bg-slate-700 rounded-xl" />
        <div className="h-5 w-28 skeleton bg-slate-200 dark:bg-slate-700 rounded-full" />
      </div>
      <div className="mt-4 h-6 w-40 skeleton bg-slate-200 dark:bg-slate-700" />
      <div className="mt-2 h-3 w-32 skeleton bg-slate-200 dark:bg-slate-700" />
      <div className="mt-2 h-16 w-full skeleton bg-slate-200 dark:bg-slate-700" />
      <div className="mt-4 h-12 w-full skeleton bg-slate-200 dark:bg-slate-700" />
      <div className="mt-4 h-8 w-full skeleton bg-slate-200 dark:bg-slate-700 rounded-xl" />
    </div>
  );
}

function LabRecordSkeleton() {
  return (
    <div className="card-elevated flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between animate-pulse">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-5 w-28 skeleton bg-slate-200 dark:bg-slate-700 rounded-full" />
          <div className="h-3 w-32 skeleton bg-slate-200 dark:bg-slate-700" />
        </div>
        <div className="mt-2 h-6 w-48 skeleton bg-slate-200 dark:bg-slate-700" />
        <div className="mt-1 h-4 w-56 skeleton bg-slate-200 dark:bg-slate-700" />
      </div>
      <div className="h-8 w-32 skeleton bg-slate-200 dark:bg-slate-700 rounded-xl shrink-0" />
    </div>
  );
}

function EmptyState({ icon: Icon, title, description, action }: {
  icon: typeof Calendar;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card-elevated p-12 text-center animate-scale-in">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
        <Icon className="h-8 w-8 text-slate-400" />
      </div>
      <p className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">{title}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PortalPage() {
  const { user, isAuthenticated, loginDemo, updateProfile } = useAuth();
  const { showToast } = useToast();

  // React Query hooks for server state
  const {
    data: appointments = [],
    isLoading: appointmentsLoading,
    isError: appointmentsError,
    refetch: refetchAppointments,
  } = useAppointments();

  const {
    data: prescriptions = [],
    isLoading: prescriptionsLoading,
    isError: prescriptionsError,
    refetch: refetchPrescriptions,
  } = usePrescriptions();

  const {
    data: labRecords = [],
    isLoading: labsLoading,
    isError: labsError,
    refetch: refetchLabs,
  } = useLabRecords();

  const {
    data: notifications = [],
    refetch: refetchNotifications,
  } = useNotifications();

  // Mutations
  const createAppointment = useCreateAppointment();
  const cancelAppointment = useCancelAppointment();
  const rescheduleAppointment = useRescheduleAppointment();
  const requestRefill = useRequestRefill();
  const triggerEmergency = useTriggerEmergencyDispatch();

  const [tab, setTab] = useState<TabKey>('overview');
  const [metric, setMetric] = useState<ChartMetric>('wellnessScore');
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [newDate, setNewDate] = useState(getTodayISO());
  const [newSlot, setNewSlot] = useState('');
  const [activeRecord, setActiveRecord] = useState<LabRecord | null>(null);
  const [telehealthApt, setTelehealthApt] = useState<Appointment | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [animatedSections, setAnimatedSections] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    address: user?.address || '',
    bloodGroup: user?.bloodGroup || '',
    emergencyContact: user?.emergencyContact || '',
    insuranceProvider: user?.insuranceProvider || '',
    insuranceId: user?.insuranceId || '',
  });

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setAnimatedSections((prev) => new Set(prev).add(entry.target.id));
            observerRef.current?.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );
    document.querySelectorAll('[id^="section-"]').forEach((el) => observerRef.current?.observe(el));
    return () => observerRef.current?.disconnect();
  }, []);

  const isSectionAnimated = (id: string) => animatedSections.has(id);

  if (!isAuthenticated || !user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="card-elevated overflow-hidden p-8 text-center sm:p-12 animate-scale-in">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl gradient-teal">
            <Lock className="h-8 w-8" />
          </div>
          <span className="mt-4 inline-block badge-brand">Secure Patient Workspace</span>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl dark:text-white">
            Your Patient Portal awaits
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Sign in to view interactive vitals trends, manage upcoming appointments, join HD video visits, request prescription refills, and download lab reports.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                loginDemo();
                showToast({
                  title: 'Welcome back, Aarav!',
                  description: 'Signed in as Demo Patient with sample appointments and labs.',
                  type: 'success',
                });
              }}
              className="btn-primary !px-6 !py-3"
            >
              <Sparkles className="h-4 w-4" />
              Explore with Demo Patient (1-Click)
            </button>
            <Link to="/login" className="btn-secondary !py-3">
              Sign In
            </Link>
            <Link to="/register" className="btn-secondary !py-3">
              Create Account
            </Link>
          </div>
          <p className="mt-5 text-xs text-slate-400">
            Demo credentials: <code>aarav.sharma@example.com</code> / <code>password123</code>
          </p>
        </div>
      </div>
    );
  }

  const upcomingCount = appointments.filter((a) => a.status === 'upcoming').length;
  const activeRxCount = prescriptions.filter((r) => r.status !== 'completed').length;
  const chartCfg = CHART_CONFIG[metric];

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile(profileForm);
    showToast({ title: 'Profile updated', description: 'Your health profile changes are saved.', type: 'success' });
  };

  const handleRescheduleSubmit = () => {
    if (!rescheduleTarget || !newSlot) return;
    rescheduleAppointment.mutate({ id: rescheduleTarget.id, date: newDate, timeSlot: newSlot });
    showToast({
      title: 'Appointment rescheduled',
      description: `${rescheduleTarget.doctorName} moved to ${formatDateReadable(newDate)} at ${newSlot}.`,
      type: 'success',
    });
    setRescheduleTarget(null);
  };

  const handleCancelAppointment = (id: string, reference: string) => {
    cancelAppointment.mutate(id);
    showToast({ title: `Cancelled ${reference}`, type: 'warning' });
  };

  const handleRequestRefill = (id: string, medication: string) => {
    requestRefill.mutate(id);
    showToast({
      title: 'Refill request sent',
      description: `${medication} queued with your pharmacy partner.`,
      type: 'success',
    });
  };

  const TABS: Array<{ id: TabKey; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'appointments', label: `Appointments (${upcomingCount})`, icon: Calendar },
    { id: 'prescriptions', label: `Prescriptions (${activeRxCount})`, icon: Pill },
    { id: 'records', label: 'Lab Records', icon: FileText },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const nextUpcoming = appointments.find((a) => a.status === 'upcoming');
  const hasError = appointmentsError || prescriptionsError || labsError;

  return (
    <div className="relative">
      {/* Background accents */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-mesh" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      {/* Global loading indicator for mutations */}
      {(createAppointment.isPending || cancelAppointment.isPending || rescheduleAppointment.isPending ||
        requestRefill.isPending || triggerEmergency.isPending) && (
        <div className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-brand-500 to-accent-500 z-50 animate-pulse" />
      )}

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-slide-up">
          <div>
            <span className="badge-brand">
              <ShieldCheck className="h-3.5 w-3.5" />
              Patient Portal &bull; {user.insuranceProvider}
            </span>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Welcome back, {user.fullName.split(' ')[0]}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Blood Group: <strong>{user.bloodGroup}</strong> &bull; Allergies: {user.allergies.length ? user.allergies.join(', ') : 'None listed'}
            </p>
          </div>
          <Link to="/appointments" className="btn-primary shrink-0">
            <Calendar className="h-4 w-4" />
            New Appointment
          </Link>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-8 flex gap-2 overflow-x-auto border-b border-slate-200 pb-3 dark:border-slate-800 animate-fade-in" style={{ animationDelay: '100ms' }}>
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  if (t.id === 'profile') {
                    setProfileForm({
                      fullName: user.fullName,
                      phone: user.phone,
                      address: user.address,
                      bloodGroup: user.bloodGroup,
                      emergencyContact: user.emergencyContact,
                      insuranceProvider: user.insuranceProvider,
                      insuranceId: user.insuranceId,
                    });
                  }
                }}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-brand-700 text-white shadow-sm dark:bg-brand-600'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Global error banner */}
        {hasError && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/30 animate-slide-down">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-rose-800 dark:text-rose-300">
                  Some data failed to load. Pull to refresh or retry.
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    refetchAppointments();
                    refetchPrescriptions();
                    refetchLabs();
                    refetchNotifications();
                  }}
                  className="btn-secondary !text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh All
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB: OVERVIEW */}
        {tab === 'overview' && (
          <div className="mt-8 space-y-8">
            {/* KPIs */}
            <section id="section-kpis" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {appointmentsLoading ? (
                [...Array(4)].map((_, i) => <KPISkeleton key={i} />)
              ) : (
                [
                  { label: 'Upcoming Visits', value: upcomingCount, sub: nextUpcoming ? `Next: ${formatDateReadable(nextUpcoming.date)}` : 'No upcoming visits', icon: Calendar, color: 'text-brand-700 bg-brand-100 dark:bg-brand-950 dark:text-brand-300' },
                  { label: 'Wellness Score', value: '92 / 100', sub: '+6 pts since Jul', icon: Activity, color: 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300' },
                  { label: 'Active Medications', value: activeRxCount, sub: prescriptions.filter(r => r.refillsLeft > 0).length > 0 ? 'Refills available' : 'No refills left', icon: Pill, color: 'text-indigo-700 bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300' },
                  { label: 'Unread Alerts', value: notifications.filter(n => !n.read).length, sub: `${labRecords.length} lab reports ready`, icon: Bell, color: 'text-rose-700 bg-rose-100 dark:bg-rose-950 dark:text-rose-300' },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div key={kpi.label} className={`card-elevated p-5 ${isSectionAnimated('section-kpis') ? 'animate-slide-up' : 'opacity-0'}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{kpi.label}</span>
                        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${kpi.color}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                      </div>
                      <p className="mt-3 font-display text-2xl font-extrabold text-slate-900 dark:text-white">{kpi.value}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</p>
                      <TrendingUp className="mt-2 h-4 w-4 text-emerald-600" />
                    </div>
                  );
                })
              )}
            </section>

            {/* Interactive Health Trends Chart */}
            <section id="section-chart" className={`${isSectionAnimated('section-chart') ? 'animate-slide-up' : 'opacity-0'} card-elevated p-6`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    6-Month Health &amp; Vitals Trend
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Switch metrics to monitor longitudinal clinical progress.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(CHART_CONFIG) as ChartMetric[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMetric(m)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                        metric === m
                          ? 'bg-brand-700 text-white dark:bg-brand-600'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {CHART_CONFIG[m].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={VITAL_TRENDS} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="vitalGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={chartCfg.color} stopOpacity={0.28} />
                        <stop offset="95%" stopColor={chartCfg.color} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                      }}
                      formatter={(val: unknown) => [`${String(val)} ${chartCfg.unit}`, chartCfg.label]}
                    />
                    <Area
                      type="monotone"
                      dataKey={metric}
                      stroke={chartCfg.color}
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#vitalGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Next Appointment Highlight */}
            {nextUpcoming && (
              <section id="section-next-appt" className="card-elevated flex flex-col gap-4 border-l-4 border-l-brand-600 p-6 sm:flex-row sm:items-center sm:justify-between ${isSectionAnimated('section-next-appt') ? 'animate-slide-right' : 'opacity-0'}">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                    Next Upcoming Visit &bull; {nextUpcoming.reference}
                  </span>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {nextUpcoming.serviceTitle} with {nextUpcoming.doctorName}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {formatDateReadable(nextUpcoming.date)} at {nextUpcoming.timeSlot} &bull; {nextUpcoming.location}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {nextUpcoming.visitType === 'video' && (
                    <button type="button" onClick={() => setTelehealthApt(nextUpcoming)} className="btn-primary !text-xs">
                      <Video className="h-3.5 w-3.5" />
                      Join Video Visit
                    </button>
                  )}
                  <button type="button" onClick={() => setTab('appointments')} className="btn-secondary !text-xs">
                    Manage Visits
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB: APPOINTMENTS */}
        {tab === 'appointments' && (
          <section id="section-appointments" className="mt-8 space-y-4">
            {appointmentsLoading ? (
              [...Array(3)].map((_, i) => <AppointmentSkeleton key={i} />)
            ) : appointments.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No appointments yet"
                description="Book your first visit to get started"
                action={<Link to="/appointments" className="btn-primary mt-4">Book your first visit</Link>}
              />
            ) : (
              appointments.map((apt, index) => {
                const statusStyle =
                  apt.status === 'upcoming'
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                    : apt.status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400';

                return (
                  <div
                    key={apt.id}
                    className={`card-elevated flex flex-col gap-4 p-6 lg:flex-row lg:items-center lg:justify-between ${isSectionAnimated('section-appointments') ? 'animate-slide-up' : 'opacity-0'}`}
                    style={{ animationDelay: `${(index % 6) * 60}ms` }}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusStyle}`}>
                          {apt.status}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">{apt.reference}</span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 capitalize dark:bg-slate-800 dark:text-slate-300">
                          {apt.visitType === 'video' ? 'Video Call' : 'In-Person'}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                        {apt.serviceTitle}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {apt.doctorName} &bull; {apt.doctorSpecialty}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {formatDateReadable(apt.date)} at {apt.timeSlot} &bull; {apt.location} &bull; {formatCurrency(apt.fee)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {apt.status === 'upcoming' && (
                        <>
                          {apt.visitType === 'video' && (
                            <button type="button" onClick={() => setTelehealthApt(apt)} className="btn-primary !py-2 !text-xs">
                              <Video className="h-3.5 w-3.5" />
                              Join Call
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadCalendarInvite(apt)}
                            className="btn-secondary !py-2 !text-xs"
                          >
                            <Download className="h-3.5 w-3.5" />
                            .ICS
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleTarget(apt);
                              setNewDate(apt.date);
                              setNewSlot(apt.timeSlot);
                            }}
                            className="btn-secondary !py-2 !text-xs"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelAppointment(apt.id, apt.reference)}
                            className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* TAB: PRESCRIPTIONS */}
        {tab === 'prescriptions' && (
          <section id="section-prescriptions" className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {prescriptionsLoading ? (
              [...Array(3)].map((_, i) => <PrescriptionSkeleton key={i} />)
            ) : prescriptions.length === 0 ? (
              <EmptyState
                icon={Pill}
                title="No active prescriptions"
                description="Prescriptions from your visits will appear here"
              />
            ) : (
              prescriptions.map((rx, index) => (
                <div
                  key={rx.id}
                  className={`card-elevated flex flex-col p-6 ${isSectionAnimated('section-prescriptions') ? 'animate-slide-up' : 'opacity-0'}`}
                  style={{ animationDelay: `${(index % 6) * 60}ms` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-indigo">
                      <Pill className="h-5 w-5" />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        rx.status === 'refill-requested'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      }`}
                    >
                      {rx.status === 'refill-requested' ? 'Refill Requested' : 'Active'}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {rx.medication}
                  </h3>
                  <p className="text-xs font-semibold text-brand-700 dark:text-brand-400">
                    {rx.dosage} &bull; {rx.frequency}
                  </p>
                  <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {rx.instructions}
                  </p>
                  <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <p>Prescribed by <strong>{rx.prescribedBy}</strong></p>
                    <p className="mt-0.5">Refills remaining: <strong>{rx.refillsLeft}</strong></p>
                    <p className="mt-0.5">Issued: <strong>{formatDateReadable(rx.issuedDate)}</strong></p>
                  </div>
                  <button
                    type="button"
                    disabled={rx.refillsLeft <= 0 || rx.status === 'refill-requested' || requestRefill.isPending}
                    onClick={() => handleRequestRefill(rx.id, rx.medication)}
                    className="btn-primary mt-4 w-full !py-2 !text-xs"
                  >
                    {requestRefill.isPending && requestRefill.variables === rx.id ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Processing...
                      </>
                    ) : rx.status === 'refill-requested'
                      ? 'Refill Processing'
                      : rx.refillsLeft > 0
                        ? 'Request Refill'
                        : 'No Refills Left'}
                  </button>
                </div>
              ))
            )}
          </section>
        )}

        {/* TAB: LAB RECORDS */}
        {tab === 'records' && (
          <section id="section-records" className="mt-8 space-y-4">
            {labsLoading ? (
              [...Array(3)].map((_, i) => <LabRecordSkeleton key={i} />)
            ) : labRecords.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No lab records yet"
                description="Completed lab results will appear here"
              />
            ) : (
              labRecords.map((rec, index) => (
                <div
                  key={rec.id}
                  className={`card-elevated flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between ${isSectionAnimated('section-records') ? 'animate-slide-up' : 'opacity-0'}`}
                  style={{ animationDelay: `${(index % 6) * 60}ms` }}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          rec.status === 'normal'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                        }`}
                      >
                        {rec.status === 'normal' ? 'All Normal' : 'Review Recommended'}
                      </span>
                      <span className="text-xs text-slate-400">{rec.category} &bull; {rec.date}</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                      {rec.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{rec.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveRecord(rec)}
                    className="btn-secondary shrink-0 !text-xs"
                  >
                    <FileText className="h-4 w-4" />
                    View Full Report
                  </button>
                </div>
              ))
            )}
          </section>
        )}

        {/* TAB: PROFILE */}
        {tab === 'profile' && (
          <section id="section-profile" className="mt-8 animate-slide-up">
            <form onSubmit={handleSaveProfile} className="card-elevated max-w-3xl p-6 sm:p-8">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Personal &amp; Insurance Details
                </h2>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-brand">
                  <User className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-name" className="input-label">Full Name</label>
                  <input
                    id="profile-name"
                    type="text"
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="profile-phone" className="input-label">Phone</label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="profile-blood" className="input-label">Blood Group</label>
                  <input
                    id="profile-blood"
                    type="text"
                    value={profileForm.bloodGroup}
                    onChange={(e) => setProfileForm({ ...profileForm, bloodGroup: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="profile-emergency" className="input-label">Emergency Contact</label>
                  <input
                    id="profile-emergency"
                    type="text"
                    value={profileForm.emergencyContact}
                    onChange={(e) => setProfileForm({ ...profileForm, emergencyContact: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="profile-address" className="input-label">Home Address</label>
                  <input
                    id="profile-address"
                    type="text"
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="profile-insurance" className="input-label">Insurance Provider</label>
                  <input
                    id="profile-insurance"
                    type="text"
                    value={profileForm.insuranceProvider}
                    onChange={(e) => setProfileForm({ ...profileForm, insuranceProvider: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="profile-member" className="input-label">Member ID</label>
                  <input
                    id="profile-member"
                    type="text"
                    value={profileForm.insuranceId}
                    onChange={(e) => setProfileForm({ ...profileForm, insuranceId: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>
              <button type="submit" className="btn-primary mt-6">
                <CheckCircle2 className="h-4 w-4" />
                Save Profile Changes
              </button>
            </form>
          </section>
        )}

        {/* Reschedule Modal */}
        <Modal
          open={Boolean(rescheduleTarget)}
          onClose={() => setRescheduleTarget(null)}
          title="Reschedule Appointment"
          subtitle={rescheduleTarget ? `${rescheduleTarget.doctorName} &bull; ${rescheduleTarget.reference}` : undefined}
          maxWidth="md"
        >
          {rescheduleTarget && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">New Date</label>
                <input
                  type="date"
                  min={getTodayISO()}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">New Time Slot</label>
                <div className="grid grid-cols-3 gap-2">
                  {(DOCTORS.find((d) => d.id === rescheduleTarget.doctorId)?.timeSlots || ['09:00 AM', '11:00 AM', '02:00 PM', '04:00 PM']).map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setNewSlot(slot)}
                      className={`rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        newSlot === slot
                          ? 'border-brand-700 bg-brand-700 text-white'
                          : 'border-slate-200 hover:border-brand-400 dark:border-slate-700'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" onClick={handleRescheduleSubmit} className="btn-primary w-full">
                Confirm New Time
              </button>
            </div>
          )}
        </Modal>

        {/* Lab Report Modal */}
        <Modal
          open={Boolean(activeRecord)}
          onClose={() => setActiveRecord(null)}
          title={activeRecord?.title}
          subtitle={activeRecord ? `Ordered by ${activeRecord.orderedBy} &bull; ${activeRecord.date}` : undefined}
          maxWidth="2xl"
        >
          {activeRecord && (
            <div className="space-y-5">
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {activeRecord.summary}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5">Marker</th>
                      <th className="py-2.5">Result</th>
                      <th className="py-2.5">Reference Range</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeRecord.metrics.map((m) => (
                      <tr key={m.label}>
                        <td className="py-3 font-medium text-slate-900 dark:text-white">{m.label}</td>
                        <td className="py-3 font-bold text-slate-900 dark:text-white">{m.value}</td>
                        <td className="py-3 text-slate-500 dark:text-slate-400">{m.range}</td>
                        <td className="py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                              m.flag === 'normal'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {m.flag}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={() => window.print()} className="btn-secondary !text-xs">
                  <Printer className="h-4 w-4" />
                  Print Report
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* Simulated Telehealth Video Room */}
        <Modal
          open={Boolean(telehealthApt)}
          onClose={() => setTelehealthApt(null)}
          title="Encrypted Telehealth Consultation"
          subtitle={telehealthApt ? `${telehealthApt.doctorName} &bull; ${telehealthApt.reference}` : undefined}
          maxWidth="2xl"
        >
          {telehealthApt && (
            <div className="space-y-4">
              <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl gradient-brand text-white">
                <div className="text-center">
                  <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-brand-600/30 ring-4 ring-brand-400/30">
                    <span className="font-display text-2xl font-extrabold">
                      {telehealthApt.doctorName.replace('Dr. ', '').split(' ').map((n) => n[0]).join('')}
                    </span>
                  </div>
                  <p className="mt-4 font-display text-lg font-bold">{telehealthApt.doctorName}</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-brand-300">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                    Connected &bull; Waiting room simulated (End-to-end encrypted)
                  </p>
                </div>
                <div className="absolute bottom-3 right-3 rounded-xl border border-white/20 bg-slate-950/70 px-3 py-2 text-xs backdrop-blur">
                  You ({camOn ? 'Camera On' : 'Camera Off'})
                </div>
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setMicOn((v) => !v)}
                  className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                    micOn
                      ? 'border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                      : 'border-rose-500 bg-rose-600 text-white'
                  }`}
                  aria-label="Toggle microphone"
                >
                  {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCamOn((v) => !v)}
                  className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                    camOn
                      ? 'border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                      : 'border-rose-500 bg-rose-600 text-white'
                  }`}
                  aria-label="Toggle camera"
                >
                  {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTelehealthApt(null);
                    showToast({ title: 'Call ended', description: 'Visit summary will appear in your portal.', type: 'info' });
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white transition-colors hover:bg-rose-700 cursor-pointer"
                  aria-label="End call"
                >
                  <PhoneOff className="h-5 w-5" />
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}