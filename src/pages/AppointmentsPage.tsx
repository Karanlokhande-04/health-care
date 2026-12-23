import { useMemo, useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  LayoutDashboard,
  RefreshCw,
  Star,
  Video,
  ShieldCheck,
  Sparkles,
  Zap,
  HeartPulse,
  Stethoscope,
} from 'lucide-react';
import { ACCENT_STYLES, ServiceIcon } from '@/components/ui/ServiceIcon';
import { useAuth } from '@/context/AuthContext';
import { useClinic } from '@/context/ClinicContext';
import { useToast } from '@/context/ToastContext';
import { DOCTORS, HEALTHCARE_SERVICES } from '@/data/seedData';
import type { Appointment, VisitType } from '@/types/healthcare';
import {
  downloadCalendarInvite,
  formatCurrency,
  formatDateReadable,
  getTodayISO,
} from '@/utils/helpers';

const STEPS = ['Service & Type', 'Choose Doctor', 'Date & Time', 'Details & Confirm'];

export function AppointmentsPage() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const { appointments, bookAppointment } = useClinic();
  const { showToast } = useToast();
  const [animatedSections, setAnimatedSections] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

  const initialDoctor = DOCTORS.find((d) => d.id === params.get('doctor')) || null;
  const initialServiceSlug =
    params.get('service') ||
    initialDoctor?.serviceSlugs[0] ||
    HEALTHCARE_SERVICES[0].slug;

  const [step, setStep] = useState(initialDoctor ? 2 : 0);
  const [serviceSlug, setServiceSlug] = useState(initialServiceSlug);
  const [visitType, setVisitType] = useState<VisitType>('in-person');
  const [doctorId, setDoctorId] = useState(initialDoctor?.id || '');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [timeSlot, setTimeSlot] = useState('');
  const [patientName, setPatientName] = useState(user?.fullName || '');
  const [patientEmail, setPatientEmail] = useState(user?.email || '');
  const [patientPhone, setPatientPhone] = useState(user?.phone || '');
  const [notes, setNotes] = useState('');
  const [confirmed, setConfirmed] = useState<Appointment | null>(null);

  const selectedService =
    HEALTHCARE_SERVICES.find((s) => s.slug === serviceSlug) || HEALTHCARE_SERVICES[0];

  const matchingDoctors = useMemo(() => {
    const list = DOCTORS.filter((d) => d.serviceSlugs.includes(selectedService.slug));
    const finalList = list.length > 0 ? list : DOCTORS;
    return visitType === 'video' ? finalList.filter((d) => d.supportsVideo) : finalList;
  }, [selectedService.slug, visitType]);

  const selectedDoctor =
    matchingDoctors.find((d) => d.id === doctorId) ||
    DOCTORS.find((d) => d.id === doctorId) ||
    matchingDoctors[0];

  // Dynamically disable already-booked slots for this doctor + date
  const bookedSlots = useMemo(() => {
    if (!selectedDoctor) return new Set<string>();
    return new Set(
      appointments
        .filter((a) => a.doctorId === selectedDoctor.id && a.date === date && a.status !== 'cancelled')
        .map((a) => a.timeSlot)
    );
  }, [appointments, selectedDoctor, date]);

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

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim() || !patientEmail.trim() || !patientPhone.trim()) {
      showToast({
        title: 'Missing patient details',
        description: 'Please enter your name, email, and phone number.',
        type: 'warning',
      });
      return;
    }
    if (!selectedDoctor || !timeSlot) {
      showToast({ title: 'Pick a time slot', description: 'Select an available time first.', type: 'warning' });
      setStep(2);
      return;
    }

    const apt = bookAppointment({
      patientName: patientName.trim(),
      patientEmail: patientEmail.trim(),
      patientPhone: patientPhone.trim(),
      serviceSlug: selectedService.slug,
      serviceTitle: selectedService.title,
      doctorId: selectedDoctor.id,
      doctorName: selectedDoctor.name,
      doctorSpecialty: selectedDoctor.specialty,
      visitType,
      date,
      timeSlot,
      notes: notes.trim(),
      fee: selectedDoctor.consultationFee,
      location:
        visitType === 'video' ? 'Encrypted Telehealth Video Room' : selectedDoctor.hospital,
    });
    setConfirmed(apt);
    showToast({
      title: `Appointment booked (${apt.reference})`,
      description: `${apt.doctorName} on ${formatDateReadable(apt.date)} at ${apt.timeSlot}.`,
      type: 'success',
    });
  };

  if (confirmed) {
    return (
      <div className="relative">
        <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-mesh" aria-hidden="true" />
        <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />
        <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
          <div className="card-elevated overflow-hidden p-8 text-center sm:p-10 animate-scale-in">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <span className="mt-4 inline-block badge-emerald">
              Booking Ref: {confirmed.reference}
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold text-slate-900 dark:text-white">
              You&rsquo;re all set, {confirmed.patientName.split(' ')[0]}!
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Confirmation details have been saved to your Patient Portal.
            </p>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left text-sm dark:border-slate-700 dark:bg-slate-800/60">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-400">Service</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{confirmed.serviceTitle}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Specialist</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{confirmed.doctorName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Date &amp; Time</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {formatDateReadable(confirmed.date)} &bull; {confirmed.timeSlot}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Visit Type</p>
                  <p className="font-semibold capitalize text-slate-900 dark:text-white">
                    {confirmed.visitType === 'video' ? 'HD Video Telehealth' : 'In-Person Clinic'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Location</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{confirmed.location}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Estimated Fee</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{formatCurrency(confirmed.fee)}</p>
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => downloadCalendarInvite(confirmed)}
                className="btn-secondary"
              >
                <Download className="h-4 w-4" />
                Add to Calendar (.ics)
              </button>
              <Link to="/portal" className="btn-primary">
                <LayoutDashboard className="h-4 w-4" />
                View in Patient Portal
              </Link>
            </div>
            <button
              type="button"
              onClick={() => {
                setConfirmed(null);
                setStep(0);
                setTimeSlot('');
                setNotes('');
              }}
              className="mt-4 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400 cursor-pointer"
            >
              Book another appointment
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Background accents */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-mesh" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {/* Header */}
        <div className="text-center animate-slide-up">
          <span className="badge-brand">
            <Zap className="h-3.5 w-3.5" />
            Instant Scheduling
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
            Book your appointment
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Real-time slot availability &bull; Zero booking fees &bull; Easy reschedule anytime
          </p>
        </div>

        {/* Trust indicators */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs font-medium text-slate-600 dark:text-slate-400 animate-fade-in" style={{ animationDelay: '100ms' }}>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            Board-certified physicians
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Video className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            Encrypted HD telehealth
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            60-second booking
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Free reschedule
          </span>
        </div>

        {/* Stepper */}
        <section id="section-stepper" className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STEPS.map((label, idx) => {
            const isCurrent = step === idx;
            const isDone = step > idx;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  if (idx < step) setStep(idx);
                }}
                className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-all ${isSectionAnimated('section-stepper') ? 'animate-slide-up' : 'opacity-0'}`}
                style={{ animationDelay: `${idx * 80}ms` }}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isDone
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-brand-700 text-white'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>
                <span className="truncate text-xs font-bold text-slate-900 dark:text-white">{label}</span>
              </button>
            );
          })}
        </section>

        {/* Main Wizard Card */}
        <section id="section-wizard" className="card-elevated mt-8 p-6 sm:p-8 ${isSectionAnimated('section-wizard') ? 'animate-slide-up' : 'opacity-0'}" style={{ animationDelay: '200ms' }}>
          {step === 0 && (
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl gradient-brand">
                  <Sparkles className="h-4 w-4" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  1. Select service &amp; visit format
                </h2>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { id: 'in-person', title: 'In-Person Clinic Visit', sub: 'Meet your physician on-site with full labs &amp; exams', icon: Building2 },
                    { id: 'video', title: 'HD Video Telehealth', sub: 'Encrypted remote visit from home or work', icon: Video },
                  ] as const
                ).map((v) => {
                  const Icon = v.icon;
                  const active = visitType === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVisitType(v.id)}
                      className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-brand-600 bg-brand-50/60 ring-2 ring-brand-500/20 dark:border-brand-500 dark:bg-brand-950/30'
                          : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{v.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{v.sub}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {HEALTHCARE_SERVICES.map((svc) => {
                  const accent = ACCENT_STYLES[svc.accent];
                  const active = serviceSlug === svc.slug;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => {
                        setServiceSlug(svc.slug);
                        setDoctorId('');
                      }}
                      className={`flex flex-col rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-brand-600 bg-brand-50/50 ring-2 ring-brand-500/20 dark:border-brand-500 dark:bg-brand-950/30'
                          : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${accent.iconBg} ${accent.iconText}`}>
                          <ServiceIcon name={svc.icon} className="h-4 w-4" />
                        </div>
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(svc.price)}
                        </span>
                      </div>
                      <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">{svc.shortTitle}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{svc.duration}</p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-end">
                <button type="button" onClick={() => setStep(1)} className="btn-primary">
                  Continue to Doctor
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl gradient-emerald">
                  <Stethoscope className="h-4 w-4" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  2. Choose your specialist for {selectedService.shortTitle}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Showing physicians supporting {visitType === 'video' ? 'video telehealth' : 'in-person clinic visits'}.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {matchingDoctors.map((doc) => {
                  const active = selectedDoctor?.id === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        setDoctorId(doc.id);
                        setTimeSlot('');
                      }}
                      className={`flex items-start gap-4 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-brand-600 bg-brand-50/60 ring-2 ring-brand-500/20 dark:border-brand-500 dark:bg-brand-950/30'
                          : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'
                      }`}
                    >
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
                        <p className="text-xs font-semibold text-brand-700 dark:text-brand-400">{doc.specialty}</p>
                        <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {doc.rating.toFixed(1)}
                          </span>
                          <span>{formatCurrency(doc.consultationFee)}</span>
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <HeartPulse className="h-3.5 w-3.5" />
                            {doc.experienceYears}yr exp
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                          Next: {doc.nextSlot}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex items-center justify-between">
                <button type="button" onClick={() => setStep(0)} className="btn-secondary">
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!doctorId && selectedDoctor) setDoctorId(selectedDoctor.id);
                    setStep(2);
                  }}
                  className="btn-primary"
                >
                  Pick Date &amp; Time
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && selectedDoctor && (
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl gradient-sky">
                  <Calendar className="h-4 w-4" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  3. Pick your preferred date &amp; time
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Booking with <strong>{selectedDoctor.name}</strong> ({selectedDoctor.hospital})
              </p>

              <div className="mt-6 grid gap-6 md:grid-cols-12">
                <div className="md:col-span-5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    <Calendar className="mr-1.5 inline h-3.5 w-3.5 text-brand-600" />
                    Select Date
                  </label>
                  <input
                    type="date"
                    min={getTodayISO()}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setTimeSlot('');
                    }}
                    className="input-field mt-2"
                  />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Selected: <strong>{formatDateReadable(date)}</strong>
                  </p>
                </div>

                <div className="md:col-span-7">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    <Clock className="mr-1.5 inline h-3.5 w-3.5 text-brand-600" />
                    Available Time Slots
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {selectedDoctor.timeSlots.map((slot) => {
                      const isBooked = bookedSlots.has(slot);
                      const active = timeSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={isBooked}
                          onClick={() => setTimeSlot(slot)}
                          className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${
                            isBooked
                              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-800/50'
                              : active
                                ? 'border-brand-700 bg-brand-700 text-white shadow-sm cursor-pointer dark:bg-brand-600'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-brand-400 hover:bg-brand-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {slot}
                          {isBooked && <span className="block text-[10px] font-normal">Booked</span>}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    {selectedDoctor.timeSlots.filter((s) => !bookedSlots.has(s)).length} slots available &bull; Booked slots shown crossed out
                  </p>
                </div>
              </div>

              <div className="mt-8 flex items-center justify-between">
                <button type="button" onClick={() => setStep(1)} className="btn-secondary">
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={!timeSlot}
                  onClick={() => setStep(3)}
                  className="btn-primary"
                >
                  Enter Patient Details
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && selectedDoctor && (
            <form onSubmit={handleConfirm}>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl gradient-rose">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  4. Confirm patient details
                </h2>
              </div>

              <div className="mt-5 grid gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <div>
                    <label htmlFor="patient-name" className="input-label">Full Name <span className="text-rose-500" aria-hidden="true">*</span></label>
                    <input
                      id="patient-name"
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="e.g., Aarav Sharma"
                      className="input-field"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="patient-email" className="input-label">Email Address <span className="text-rose-500" aria-hidden="true">*</span></label>
                      <input
                        id="patient-email"
                        type="email"
                        required
                        value={patientEmail}
                        onChange={(e) => setPatientEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label htmlFor="patient-phone" className="input-label">Phone Number <span className="text-rose-500" aria-hidden="true">*</span></label>
                      <input
                        id="patient-phone"
                        type="tel"
                        required
                        value={patientPhone}
                        onChange={(e) => setPatientPhone(e.target.value)}
                        placeholder="+1 (415) 555-0190"
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="patient-notes" className="input-label">Reason for Visit / Notes (Optional)</label>
                    <textarea
                      id="patient-notes"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Share symptoms, questions, or medications so your doctor can prepare..."
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:col-span-5 dark:border-slate-700 dark:bg-slate-800/60">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Booking Summary
                  </h3>
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Service</span>
                      <span className="text-right font-semibold text-slate-900 dark:text-white">{selectedService.shortTitle}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Doctor</span>
                      <span className="text-right font-semibold text-slate-900 dark:text-white">{selectedDoctor.name}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Format</span>
                      <span className="font-semibold capitalize text-slate-900 dark:text-white">
                        {visitType === 'video' ? 'HD Video Visit' : 'In-Person Clinic'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Date</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{formatDateReadable(date)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Time</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{timeSlot}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-extrabold text-slate-900 dark:border-slate-700 dark:text-white">
                      <span>Estimated Total</span>
                      <span>{formatCurrency(selectedDoctor.consultationFee)}</span>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                    No payment required now. Pay at visit or apply your insurance plan at check-in.
                  </p>
                </div>
              </div>

              <div className="mt-8 flex items-center justify-between">
                <button type="button" onClick={() => setStep(2)} className="btn-secondary">
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button type="submit" className="btn-primary !px-6">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Appointment
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}