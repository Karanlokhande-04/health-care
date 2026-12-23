import { useEffect, useState, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ambulance,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  HeartPulse,
  PhoneCall,
  ShieldCheck,
  Siren,
  Sparkles,
  Star,
  Zap,
  Users,
  Brain,
  Microscope,
  Stethoscope,
  Video,
} from 'lucide-react';
import { ACCENT_STYLES } from '@/components/ui/ServiceIcon';
import { useAuth } from '@/context/AuthContext';
import { useClinic } from '@/context/ClinicContext';
import { useToast } from '@/context/ToastContext';
import { DOCTORS, HEALTHCARE_SERVICES } from '@/data/seedData';
import type { EmergencyDispatch } from '@/types/healthcare';
import { formatCurrency } from '@/utils/helpers';

const SYMPTOM_CHIPS = [
  'Chest Pain / Tightness',
  'Shortness of Breath',
  'Severe Bleeding',
  'Sudden Dizziness',
  'High Fever (103°F+)',
  'Allergic Reaction',
  'Head Injury',
  'Fracture / Trauma',
];

function EmergencyDispatchWidget() {
  const { user } = useAuth();
  const { activeDispatch, triggerEmergencyDispatch, advanceDispatchStage, clearDispatch } = useClinic();
  const { showToast } = useToast();

  const [severity, setSeverity] = useState<EmergencyDispatch['severity']>('urgent');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [patientName, setPatientName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState(user?.address || '');

  // Simulate realistic EMS status progression
  useEffect(() => {
    if (!activeDispatch || activeDispatch.stage === 'arrived') return;
    const timer = setTimeout(() => {
      if (activeDispatch.stage === 'requested') {
        advanceDispatchStage('dispatched', Math.max(activeDispatch.etaMinutes - 2, 4));
      } else if (activeDispatch.stage === 'dispatched') {
        advanceDispatchStage('en-route', Math.max(activeDispatch.etaMinutes - 3, 2));
      } else if (activeDispatch.stage === 'en-route') {
        advanceDispatchStage('arrived', 0);
      }
    }, 5500);
    return () => clearTimeout(timer);
  }, [activeDispatch, advanceDispatchStage]);

  const toggleSymptom = (sym: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym]
    );
  };

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim() || !phone.trim() || !address.trim()) {
      showToast({
        title: 'Complete required fields',
        description: 'Enter name, phone, and pickup address for rapid dispatch.',
        type: 'warning',
      });
      return;
    }
    const d = triggerEmergencyDispatch({
      severity,
      symptoms: selectedSymptoms.length > 0 ? selectedSymptoms : ['General Emergency Assessment'],
      patientName,
      phone,
      address,
    });
    showToast({
      title: `Dispatch active (${d.reference})`,
      description: `Simulated unit ${d.unitNumber} assigned. ETA ${d.etaMinutes} min.`,
      type: 'error',
    });
  };

  const stages: Array<{ key: EmergencyDispatch['stage']; label: string; icon: typeof Ambulance }> = [
    { key: 'requested', label: 'Triage Logged', icon: ShieldCheck },
    { key: 'dispatched', label: 'Unit Dispatched', icon: Zap },
    { key: 'en-route', label: 'En Route', icon: Ambulance },
    { key: 'arrived', label: 'Arrived', icon: CheckCircle2 },
  ];

  const currentIdx = activeDispatch ? stages.findIndex((s) => s.key === activeDispatch.stage) : -1;

  return (
    <div className="card-elevated border-rose-200/80 bg-rose-50/40 p-6 sm:p-8 dark:border-rose-900/60 dark:bg-rose-950/20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
            <Siren className="h-3.5 w-3.5 animate-pulse" />
            Interactive Emergency Dispatch (Demo Simulation)
          </span>
          <h2 className="mt-3 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Request Rapid Triage &amp; Ambulance
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            For real life-threatening emergencies, always dial <strong>911</strong> or your local emergency number immediately.
          </p>
        </div>
        <a href="tel:911" className="btn-danger shrink-0">
          <PhoneCall className="h-4 w-4" />
          Call 911 / ER Desk
        </a>
      </div>

      {activeDispatch ? (
        <div className="mt-6 rounded-2xl border border-rose-200 bg-white p-6 shadow-sm dark:border-rose-900 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
                <Ambulance className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Reference {activeDispatch.reference} &bull; {activeDispatch.unitNumber}
                </p>
                <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {activeDispatch.stage === 'arrived'
                    ? 'Medical unit has arrived'
                    : `Estimated Arrival: ${activeDispatch.etaMinutes} min`}
                </p>
              </div>
            </div>
            <button type="button" onClick={clearDispatch} className="btn-secondary !py-1.5 !text-xs">
              End Simulation
            </button>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stages.map((st, idx) => {
              const done = idx <= currentIdx;
              const Icon = st.icon;
              return (
                <div
                  key={st.key}
                  className={`rounded-xl border p-3 text-center transition-all ${
                    done
                      ? 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200'
                      : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/50'
                  }`}
                >
                  <Icon className="mx-auto h-4 w-4" />
                  <p className="mt-1 text-xs font-bold">{st.label}</p>
                </div>
              );
            })}
          </div>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Patient: <strong>{activeDispatch.patientName}</strong> &bull; Location: <strong>{activeDispatch.address}</strong> &bull; Symptoms: {activeDispatch.symptoms.join(', ')}
          </p>
        </div>
      ) : (
        <form onSubmit={handleDispatch} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Select Severity Level
            </label>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {(
                [
                  { id: 'critical', label: 'Critical', sub: 'Immediate ALS unit', icon: AlertTriangle },
                  { id: 'urgent', label: 'Urgent', sub: 'Priority ER response', icon: Zap },
                  { id: 'moderate', label: 'Moderate', sub: 'Fast-track triage', icon: HeartPulse },
                ] as const
              ).map((lvl) => {
                const Icon = lvl.icon;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setSeverity(lvl.id)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      severity === lvl.id
                        ? 'border-rose-500 bg-white ring-2 ring-rose-500/20 dark:bg-slate-900'
                        : 'border-rose-200/70 bg-white/70 hover:bg-white dark:border-slate-700 dark:bg-slate-900/50'
                    }`}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{lvl.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{lvl.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Primary Symptoms (Optional)
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {SYMPTOM_CHIPS.map((sym) => {
                const active = selectedSymptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleSymptom(sym)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-rose-600 text-white'
                        : 'border border-rose-200 bg-white text-slate-700 hover:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Patient full name"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="input-field"
              required
            />
            <input
              type="tel"
              placeholder="Callback phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input-field"
              required
            />
            <input
              type="text"
              placeholder="Pickup / street address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="input-field"
              required
            />
          </div>

          <button type="submit" className="btn-danger !px-6 !py-3 w-full sm:w-auto">
            <AlertTriangle className="h-4 w-4" />
            Simulate Emergency Dispatch
          </button>
        </form>
      )}
    </div>
  );
}

function MentalWellnessCheckWidget() {
  const [scores, setScores] = useState<Record<number, number>>({});
  const questions = [
    'Over the last 2 weeks, how often have you felt overwhelmed, anxious, or on edge?',
    'How often have you had trouble relaxing or getting restful sleep?',
    'How often have you felt low on energy or disconnected from daily activities?',
  ];
  const options = [
    { value: 0, label: 'Not at all' },
    { value: 1, label: 'Several days' },
    { value: 2, label: 'More than half the days' },
    { value: 3, label: 'Nearly every day' },
  ];

  const answeredCount = Object.keys(scores).length;
  const total = Object.values(scores).reduce((sum, v) => sum + v, 0);

  const guidance =
    total <= 2
      ? {
          level: 'Thriving / Low Stress',
          color: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300',
          text: 'Your recent stress levels look balanced. Preventive mindfulness or a routine wellness check-in can help keep things steady.',
        }
      : total <= 5
        ? {
            level: 'Mild to Moderate Strain',
            color: 'text-amber-800 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300',
            text: 'You may be carrying extra stress right now. Speaking with a therapist for sleep and stress-recovery tools could feel genuinely helpful.',
          }
        : {
            level: 'Elevated Stress — Support Recommended',
            color: 'text-indigo-800 bg-indigo-50 border-indigo-200 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-300',
            text: 'You do not have to carry this alone. Consider booking a confidential session with Dr. Marcus Bennett or Dr. Hannah Brooks this week.',
          };

  return (
    <div className="card-elevated border-indigo-200/80 bg-indigo-50/40 p-6 sm:p-8 dark:border-indigo-900/60 dark:bg-indigo-950/20">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">
        <Sparkles className="h-3.5 w-3.5" />
        Private 30-Second Wellness Check-In
      </span>
      <h2 className="mt-3 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
        How have you been feeling lately?
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        Your answers stay strictly in your browser and are never saved or sent anywhere.
      </p>

      <div className="mt-6 space-y-5">
        {questions.map((q, qIdx) => (
          <div key={q} className="rounded-2xl border border-indigo-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {qIdx + 1}. {q}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {options.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setScores((prev) => ({ ...prev, [qIdx]: opt.value }))}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                    scores[qIdx] === opt.value
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {answeredCount === questions.length && (
        <div className={`mt-6 rounded-2xl border p-5 ${guidance.color}`}>
          <p className="font-display text-base font-bold">
            Result: {guidance.level} ({total}/9)
          </p>
          <p className="mt-1 text-sm">{guidance.text}</p>
          <Link to="/appointments?service=mental-health" className="btn-primary mt-4 !bg-indigo-600 hover:!bg-indigo-700">
            <Calendar className="h-4 w-4" />
            Book Confidential Consultation
          </Link>
        </div>
      )}
    </div>
  );
}

export function ServiceDetailPage() {
  const { slug } = useParams();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [animatedSections, setAnimatedSections] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const service = HEALTHCARE_SERVICES.find((s) => s.slug === slug);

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

  if (!service) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">Service not found</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">Let&rsquo;s get you back to our medical services directory.</p>
        <Link to="/services" className="btn-primary mt-6">
          <ArrowLeft className="h-4 w-4" />
          Back to Services
        </Link>
      </div>
    );
  }

  const accent = ACCENT_STYLES[service.accent];
  const specialists = DOCTORS.filter((d) => d.serviceSlugs.includes(service.slug));

  const SERVICE_ICONS: Record<string, typeof Brain> = {
    'mental-health': Brain,
    'primary-care': HeartPulse,
    'emergency-care': Siren,
    'diagnostics': Microscope,
    'specialty': Stethoscope,
    'urgent-care': Zap,
    'telehealth': Video,
    'womens-health': Users,
    'pediatrics': Users,
  };

  const ServiceIconComponent = SERVICE_ICONS[service.slug] || Stethoscope;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      {/* Background accents */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      <Link to="/services" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400 animate-slide-right">
        <ArrowLeft className="h-4 w-4" />
        All Services
      </Link>

      {/* Hero Banner */}
      <section id="section-hero" className="mt-5 overflow-hidden rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className={`lg:col-span-8 ${isSectionAnimated('section-hero') ? 'animate-slide-up' : 'opacity-0'}`}>
            <div className="flex flex-wrap items-center gap-3">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${accent.iconBg} ${accent.iconText}`}>
                <ServiceIconComponent className="h-6 w-6" />
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${accent.badgeBg}`}>
                {service.category}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {service.rating} ({service.reviewCount} reviews)
              </span>
            </div>

            <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              {service.title}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {service.description}
            </p>

            <div className="mt-6 flex flex-wrap gap-4 text-sm">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <Clock className="h-4 w-4 text-brand-600" />
                Duration: <strong>{service.duration}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <HeartPulse className="h-4 w-4 text-brand-600" />
                {service.availability}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <ShieldCheck className="h-4 w-4 text-brand-600" />
                Most insurance plans accepted
              </span>
            </div>
          </div>

          <div className={`rounded-2xl border border-slate-200 bg-slate-50 p-6 lg:col-span-4 ${isSectionAnimated('section-hero') ? 'animate-slide-up' : 'opacity-0'}`} style={{ animationDelay: '200ms' }}>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Transparent Visit Pricing
            </p>
            <p className="mt-1 font-display text-4xl font-extrabold text-slate-900 dark:text-white">
              {formatCurrency(service.price)}
            </p>
            <Link to={`/appointments?service=${service.slug}`} className="btn-primary mt-6 w-full">
              <Calendar className="h-4 w-4" />
              Book This Service
            </Link>
          </div>
        </div>
      </section>

      {/* Special Interactive Widgets */}
      {service.slug === 'emergency-care' && (
        <section id="section-emergency" className="mt-10">
          <EmergencyDispatchWidget />
        </section>
      )}
      {service.slug === 'mental-health' && (
        <section id="section-mental" className="mt-10">
          <MentalWellnessCheckWidget />
        </section>
      )}

      {/* Care Timeline + Included */}
      <section id="section-timeline" className="mt-12 grid gap-8 lg:grid-cols-12">
        <div className={`lg:col-span-7 ${isSectionAnimated('section-timeline') ? 'animate-slide-up' : 'opacity-0'}`}>
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            What to expect &mdash; Step by step
          </h2>
          <div className="mt-6 space-y-4">
            {service.steps.map((step, i) => (
              <div key={step.title} className="card-elevated flex gap-4 p-5">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-sm font-extrabold ${accent.iconBg} ${accent.iconText}`}>
                  0{i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {step.title}
                    </h3>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {step.duration}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`space-y-6 lg:col-span-5 ${isSectionAnimated('section-timeline') ? 'animate-slide-up' : 'opacity-0'}`} style={{ animationDelay: '100ms' }}>
          <div className="card-elevated p-6">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              What&rsquo;s included
            </h3>
            <ul className="mt-4 space-y-3">
              {service.included.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card-elevated p-6">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              How to prepare
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              {service.preparation.map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Specialists */}
      {specialists.length > 0 && (
        <section id="section-specialists" className="mt-14">
          <div className="flex items-center justify-between animate-slide-up">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Specialists in {service.shortTitle}
            </h2>
            <Link to="/doctors" className="btn-secondary text-xs shrink-0">
              View all doctors
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {specialists.map((doc, index) => (
              <div key={doc.id} className={`card-elevated flex items-center gap-4 p-5 ${isSectionAnimated('section-specialists') ? 'animate-slide-up' : 'opacity-0'}`} style={{ animationDelay: `${(index % 6) * 60}ms` }}>
                <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br font-bold text-white ${doc.avatarGradient}`}>
                  {doc.initials}
                  {doc.availableToday && (
                    <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-[10px] font-bold text-white" title="Available today">
                      ✓
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                    {doc.name}
                  </p>
                  <p className="truncate text-xs font-medium text-brand-700 dark:text-brand-400">{doc.specialty}</p>
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <Clock className="h-3 w-3" />
                      {doc.nextSlot}
                    </span>
                    <Link
                      to={`/appointments?service=${service.slug}&doctor=${doc.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-400"
                    >
                      Book
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FAQs */}
      {service.faqs.length > 0 && (
        <section id="section-faq" className="mt-14 max-w-3xl">
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white animate-slide-up">
            Common questions
          </h2>
          <div className="mt-5 space-y-3 animate-fade-in">
            {service.faqs.map((faq, idx) => (
              <div key={faq.question} className="card-elevated overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left cursor-pointer"
                >
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{faq.question}</span>
                  <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${openFaq === idx ? 'rotate-180 text-brand-600' : ''}`} />
                </button>
                {openFaq === idx && (
                  <div className="border-t border-slate-100 px-5 py-3.5 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400 animate-slide-up">
                    {faq.answer}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}