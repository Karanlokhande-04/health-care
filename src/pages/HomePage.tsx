import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Heart,
  Play,
  Search,
  ShieldCheck,
  Siren,
  Sparkles,
  Star,
  Video,
  Zap,
  Brain,
  HeartPulse,
  Users,
  Award,
  TrendingUp,
  MapPin,
  Phone,
  Mail,
} from 'lucide-react';
import { ACCENT_STYLES, ServiceIcon } from '@/components/ui/ServiceIcon';
import { VideoModal } from '@/components/ui/VideoModal';
import { useClinic } from '@/context/ClinicContext';
import { DOCTORS, HEALTHCARE_SERVICES, HOME_FAQS, TESTIMONIALS } from '@/data/seedData';
import type { ServiceCategory } from '@/types/healthcare';
import { formatCurrency } from '@/utils/helpers';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/helpers';

const CATEGORIES: Array<'All' | ServiceCategory> = [
  'All',
  'Primary Care',
  'Urgent & Emergency',
  'Mental Health',
  'Specialty',
  'Diagnostics',
];

const TRUST_BADGES = [
  { icon: ShieldCheck, label: 'Board-certified physicians', color: 'text-brand-600 dark:text-brand-400' },
  { icon: Award, label: '4.9/5 from 4,900+ patients', color: 'text-amber-600 dark:text-amber-400' },
  { icon: Video, label: 'Same-day HD telehealth', color: 'text-brand-600 dark:text-brand-400' },
  { icon: Zap, label: '60-second booking', color: 'text-sky-600 dark:text-sky-400' },
  { icon: Users, label: '50,000+ patients served', color: 'text-emerald-600 dark:text-emerald-400' },
  { icon: TrendingUp, label: '92% wellness index avg.', color: 'text-indigo-600 dark:text-indigo-400' },
];

const LIVE_STATS = [
  { label: 'Patients Today', value: '247', trend: '+12%', trendColor: 'text-emerald-600' },
  { label: 'Active Telehealth', value: '34', trend: '+5', trendColor: 'text-sky-600' },
  { label: 'Lab Results Ready', value: '89', trend: '+8', trendColor: 'text-amber-600' },
  { label: 'Emergency Dispatch', value: '3', trend: 'Active', trendColor: 'text-rose-600' },
];

export function HomePage() {
  const navigate = useNavigate();
  const { favoriteDoctorIds, toggleFavoriteDoctor } = useClinic();
  const [videoOpen, setVideoOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ServiceCategory>('All');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrolled, setScrolled] = useState(false);
  const [animatedSections, setAnimatedSections] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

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

  const filteredServices =
    selectedCategory === 'All'
      ? HEALTHCARE_SERVICES
      : HEALTHCARE_SERVICES.filter((s) => s.category === selectedCategory);

  const featuredDoctors = DOCTORS.slice(0, 4);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      navigate('/doctors');
      return;
    }
    const lower = q.toLowerCase();
    const matchedService = HEALTHCARE_SERVICES.find(
      (s) => s.title.toLowerCase().includes(lower) || s.category.toLowerCase().includes(lower)
    );
    if (matchedService) {
      navigate(`/services/${matchedService.slug}`);
    } else {
      navigate(`/doctors?q=${encodeURIComponent(q)}`);
    }
  };

  const isSectionAnimated = (id: string) => animatedSections.has(id);

  return (
    <div className="overflow-x-clip">
      {/* ANIMATED BACKGROUND MESH */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-mesh" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      {/* HERO SECTION */}
      <section id="section-hero" className="relative border-b border-slate-200/70 bg-gradient-to-b from-brand-50/70 via-white to-slate-50 dark:border-slate-800/70 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950">
        {/* Floating Orbital Accents */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-brand-300/20 blur-3xl animate-pulse-soft dark:bg-brand-600/15" />
          <div className="absolute -bottom-40 -left-40 h-80 w-80 rounded-full bg-wellness-300/20 blur-3xl animate-pulse-soft dark:bg-wellness-600/15" style={{ animationDelay: '1s' }} />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-96 w-96 rounded-full bg-brand-200/10 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-16 lg:px-8">
          {/* Top Announcement Bar */}
          <div
            className={`transition-all duration-500 ${scrolled ? 'opacity-0 pointer-events-none -translate-y-4' : 'opacity-100'}`}
            aria-live="polite"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-brand-800 shadow-sm dark:border-brand-800/80 dark:bg-slate-900/90 dark:text-brand-300 animate-slide-right">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                <span>Open Now • Avg ER wait: 12 min • Same-day telehealth available</span>
              </div>
            </div>
          </div>

          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Left Copy */}
            <div className={`lg:col-span-7 ${isSectionAnimated('section-hero') ? 'animate-slide-up' : 'opacity-0'}`}>
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-brand-800 shadow-sm dark:border-brand-800/80 dark:bg-slate-900/90 dark:text-brand-300 animate-fade-in" style={{ animationDelay: '100ms' }}>
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                Open Now • Avg ER wait: 12 min • Same-day telehealth available
              </div>

              <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white animate-slide-up" style={{ animationDelay: '200ms' }}>
                Modern healthcare,{' '}
                <span className="bg-gradient-to-r from-brand-700 via-brand-600 to-emerald-600 bg-clip-text text-transparent dark:from-brand-400 dark:via-brand-300 dark:to-emerald-300">
                  built around you.
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300 animate-slide-up" style={{ animationDelay: '300ms' }}>
                Book in-person or encrypted video visits in under 60 seconds, track lab results and vitals in real time, and access 24/7 emergency care from board-certified specialists.
              </p>

              {/* Quick Search Bar */}
              <form
                onSubmit={handleQuickSearch}
                className="mt-8 flex flex-col gap-2.5 rounded-2xl border border-wellness-200 bg-white p-2 shadow-xl shadow-wellness-900/5 sm:flex-row sm:items-center dark:border-wellness-700/80 dark:bg-wellness-900 animate-slide-right"
                style={{ animationDelay: '400ms' }}
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-wellness-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search doctors, specialties (e.g., Cardiology, Mental Health)..."
                    className="w-full rounded-xl bg-transparent py-2.5 pl-10 pr-3 text-sm text-wellness-900 placeholder:text-wellness-400 focus:outline-none dark:text-wellness-100"
                    autoComplete="off"
                  />
                </div>
                <Button type="submit" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Find Care
                </Button>
              </form>

              {/* Primary CTAs */}
              <div className="mt-6 flex flex-wrap items-center gap-3 animate-slide-right" style={{ animationDelay: '500ms' }}>
                <Link to="/appointments" className="btn-primary !px-6 !py-3 group">
                  <Calendar className="h-4 w-4" />
                  Book Appointment
                </Link>
                <Link to="/services/emergency-care" className="btn-danger !px-6 !py-3 group">
                  <Siren className="h-4 w-4" />
                  24/7 Emergency Help
                </Link>
                <Link to="/portal" className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-semibold text-primary-700 transition-colors hover:text-primary-900 dark:text-primary-400 dark:hover:text-primary-200">
                  Open Patient Portal
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {/* Trust Strip */}
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-slate-600 dark:text-slate-400 animate-fade-in" style={{ animationDelay: '600ms' }}>
                {TRUST_BADGES.map((badge) => (
                  <span key={badge.label} className="inline-flex items-center gap-1.5">
                    <badge.icon className={`h-4 w-4 ${badge.color}`} />
                    {badge.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Right Interactive Media Showcase */}
            <div className={`lg:col-span-5 ${isSectionAnimated('section-hero') ? 'animate-slide-up' : 'opacity-0'}`} style={{ animationDelay: '300ms' }}>
              <div className="relative">
                {/* Main Video Showcase Card */}
                <div className="group relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 shadow-2xl shadow-brand-900/15 dark:border-slate-700/80">
                  <video
                    src="/assets/welcome.mp4"
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="aspect-[16/10] w-full object-cover opacity-95 transition-transform duration-500 group-hover:scale-105"
                    aria-label="Clinic tour video"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                  <button
                    type="button"
                    onClick={() => setVideoOpen(true)}
                    className="absolute inset-0 flex items-center justify-center cursor-pointer"
                    aria-label="Play welcome video with audio"
                  >
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-brand-700 shadow-xl transition-transform duration-200 group-hover:scale-110">
                      <Play className="ml-1 h-7 w-7 fill-brand-700" />
                    </span>
                  </button>
                  <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-center justify-between text-white">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-brand-300">
                        Clinic Tour & Welcome
                      </p>
                      <p className="text-sm font-bold">Watch our 4-second intro with audio</p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-brand-200">
                      <Zap className="h-3.5 w-3.5" />
                      <span>4s loop</span>
                    </div>
                  </div>
                </div>

                {/* Live Patient Telemetry Preview Cards */}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {[
                    { label: 'Next Available', value: 'Today, 1:45 PM', sub: 'Dr. Priya Nair • Lab Hub', icon: Clock, iconColor: 'text-brand-600 dark:text-brand-400', bg: 'bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/50 dark:to-brand-800/50' },
                    { label: 'Wellness Index', value: '92 / 100', sub: '+6% vs last month', icon: Activity, iconColor: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-gradient-to-br from-wellness-50 to-wellness-100 dark:from-wellness-900/50 dark:to-wellness-800/50' },
                    { label: 'Active Visits', value: '34', sub: '12 in telehealth', icon: Video, iconColor: 'text-sky-600 dark:text-sky-400', bg: 'bg-gradient-to-br from-sky-50 to-sky-100 dark:from-sky-900/50 dark:to-sky-800/50' },
                    { label: 'Avg Wait Time', value: '8 min', sub: '60% below national avg', icon: TrendingUp, iconColor: 'text-amber-600 dark:text-amber-400', bg: 'bg-gradient-to-br from-accent-50 to-accent-100 dark:from-accent-900/50 dark:to-accent-800/50' },
                  ].map((stat, i) => (
                    <div key={stat.label} className={`card-surface p-4 ${stat.bg} animate-slide-right`} style={{ animationDelay: `${700 + i * 100}ms` }}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</span>
                        <stat.icon className={`h-4 w-4 ${stat.iconColor}`} />
                      </div>
                      <p className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">{stat.value}</p>
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{stat.sub}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Stats Strip */}
          <div
            id="section-live-stats"
            className="mt-14 grid grid-cols-2 gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:grid-cols-4 sm:p-8 dark:border-slate-800 dark:bg-slate-900 animate-slide-up"
          >
            {LIVE_STATS.map((stat) => (
              <div key={stat.label} className="text-center relative">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 h-px w-1/2 bg-gradient-to-r from-transparent via-slate-200 to-transparent dark:via-slate-700" />
                <p className="font-display text-2xl font-extrabold text-brand-700 sm:text-3xl dark:text-brand-400">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">{stat.label}</p>
                <p className="mt-1.5 text-xs font-semibold {stat.trendColor} flex items-center justify-center gap-1">
                  <TrendingUp className="h-3 w-3" />
                  {stat.trend}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SERVICES SHOWCASE */}
      <section id="section-services" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
          <div className="animate-slide-up">
            <span className="badge-brand">
              <Sparkles className="h-3.5 w-3.5" />
              Comprehensive Care
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Everything your health needs, under one roof
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base dark:text-slate-400">
              Filter by department to explore transparent pricing, care timelines, and same-day availability.
            </p>
          </div>
          <Link to="/services" className="btn-secondary shrink-0 animate-slide-right">
            View all services
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-8 flex flex-wrap gap-2 animate-fade-in">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-brand-700 text-white shadow-sm dark:bg-brand-600'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-brand-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((svc, index) => {
            const accent = ACCENT_STYLES[svc.accent];
            return (
              <Link
                key={svc.id}
                to={`/services/${svc.slug}`}
                className={`group card-elevated flex flex-col p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl ${accent.ring} animate-slide-up`}
                style={{ animationDelay: `${index * 80}ms` }}
              >
                <div className="flex items-start justify-between">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${accent.iconBg} ${accent.iconText}`}>
                    <ServiceIcon name={svc.icon} className="h-6 w-6" />
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${accent.badgeBg}`}>
                    {svc.category}
                  </span>
                </div>

                <h3 className="mt-5 font-display text-xl font-bold text-slate-900 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-300">
                  {svc.title}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {svc.tagline}
                </p>

                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(svc.price)}</span>
                    <span className="text-slate-400"> • {svc.duration}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-brand-700 transition-transform group-hover:translate-x-1 dark:text-brand-400">
                    Explore
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* FEATURED DOCTORS */}
      <section id="section-doctors" className="border-y border-slate-200/70 bg-white py-16 sm:py-24 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
            <div className="animate-slide-up">
              <span className="badge-brand">Trusted Specialists</span>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                Meet our top-rated doctors
              </h2>
              <p className="mt-2 text-sm text-slate-600 sm:text-base dark:text-slate-400">
                Compassionate experts dedicated to clear communication and evidence-based care.
              </p>
            </div>
            <Link to="/doctors" className="btn-secondary shrink-0 animate-slide-right">
              Browse all {DOCTORS.length} specialists
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featuredDoctors.map((doc, index) => {
              const isFav = favoriteDoctorIds.includes(doc.id);
              return (
                <div key={doc.id} className="card-elevated flex flex-col p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl animate-slide-up" style={{ animationDelay: `${index * 80}ms` }}>
                  <div className="flex items-start justify-between">
                    <div className={`relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br text-lg font-extrabold text-white shadow-md ${doc.avatarGradient}`}>
                      {doc.initials}
                      {doc.availableToday && (
                        <span
                          title="Available today"
                          className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900 animate-pulse-soft"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFavoriteDoctor(doc.id)}
                      className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label={isFav ? 'Remove favorite' : 'Save doctor'}
                    >
                      <Heart className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                  </div>

                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {doc.name}
                  </h3>
                  <p className="text-xs font-semibold text-brand-700 dark:text-brand-400">{doc.specialty}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {doc.experienceYears} yrs exp • {doc.education.split(' ')[0]}
                  </p>

                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {doc.rating.toFixed(1)}
                    </span>
                    <span className="text-slate-400">({doc.reviewCount} reviews)</span>
                  </div>

                  <div className="mt-4 flex-1 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/70">
                    <span className="text-slate-500 dark:text-slate-400">Next slot: </span>
                    <span className="font-semibold text-slate-900 dark:text-white">{doc.nextSlot}</span>
                  </div>

                  <Link
                    to={`/appointments?doctor=${doc.id}`}
                    className="btn-primary mt-4 w-full !py-2 !text-xs"
                  >
                    Book {formatCurrency(doc.consultationFee)}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="section-how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="text-center animate-slide-up">
          <span className="badge-brand">Effortless Experience</span>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
            From symptom to care in 3 simple steps
          </h2>
        </div>

        <div className="mt-12 grid gap-8 md:grid-cols-3">
          {[
            {
              step: '01',
              icon: Search,
              title: 'Choose your care & doctor',
              desc: 'Filter by specialty, real-time availability, language, or telehealth support—with clear upfront pricing.',
              gradient: 'gradient-teal',
            },
            {
              step: '02',
              icon: Calendar,
              title: 'Book instantly in 60 seconds',
              desc: 'Pick your exact date and slot, receive a booking reference (VC-XXXXXX), and download a calendar invite.',
              gradient: 'gradient-emerald',
            },
            {
              step: '03',
              icon: HeartPulse,
              title: 'Track results in your portal',
              desc: 'Access HD video visits, lab trend charts, prescriptions, refill requests, and visit summaries anytime.',
              gradient: 'gradient-rose',
            },
          ].map((item, index) => (
            <div key={item.step} className="card-elevated relative p-7 group animate-slide-up" style={{ animationDelay: `${index * 100}ms` }}>
              <div className={`absolute -top-3 -right-3 flex h-14 w-14 items-center justify-center rounded-2xl ${item.gradient} opacity-10 group-hover:opacity-20 transition-opacity`}>
                <item.icon className="h-7 w-7 text-white" />
              </div>
              <span className="font-display text-4xl font-extrabold text-brand-100 dark:text-brand-900/70">
                {item.step}
              </span>
              <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.desc}
              </p>
              <div className="mt-5 flex items-center gap-2 text-brand-600 dark:text-brand-400">
                <CheckCircle2 className="h-5 w-5" />
                <span className="font-semibold">Completed</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section id="section-testimonials" className="border-y border-slate-200/70 bg-brand-50/40 py-16 sm:py-24 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center animate-slide-up">
            <span className="badge-brand">Patient Stories</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Trusted by thousands of families
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((t, index) => (
              <div key={t.id} className="card-elevated flex flex-col p-6 animate-slide-up" style={{ animationDelay: `${index * 100}ms` }}>
                <div className="flex items-center gap-0.5 text-amber-400">
                  {Array.from({ length: t.rating }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-400" />
                  ))}
                </div>
                <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  “{t.quote}”
                </p>
                <div className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${t.gradient}`}>
                    {t.initials}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{t.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.role} • {t.service}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LIVE FEATURES SHOWCASE */}
      <section id="section-live-features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="text-center animate-slide-up">
          <span className="badge-emerald">Real-Time Capabilities</span>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
            Live features that put you in control
          </h2>
          <p className="mt-2 max-w-2xl mx-auto text-sm text-slate-600 sm:text-base dark:text-slate-400">
            Real-time updates, instant notifications, and live tracking—no refresh needed.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Zap, title: 'Instant Booking', desc: 'Real-time slot availability with 60-second confirmation', gradient: 'gradient-sky', stat: '< 1 min', label: 'Avg confirm' },
            { icon: Activity, title: 'Live Vitals', desc: 'Continuous health metrics sync from wearables & devices', gradient: 'gradient-rose', stat: '24/7', label: 'Monitoring' },
            { icon: Brain, title: 'AI Triage', desc: 'Smart symptom checker routes you to the right specialist', gradient: 'gradient-purple', stat: '94%', label: 'Accuracy' },
            { icon: Siren, title: 'Emergency Dispatch', desc: 'One-tap ambulance with live ETA tracking & hospital prep', gradient: 'gradient-amber', stat: '8 min', label: 'Avg response' },
          ].map((feature, index) => (
            <div key={feature.title} className="card-elevated p-6 group animate-slide-up" style={{ animationDelay: `${index * 100}ms` }}>
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${feature.gradient}`}>
                <feature.icon className="h-6 w-6 text-white" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{feature.desc}</p>
              <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/50">
                <div className="text-center">
                  <p className="font-display text-xl font-extrabold text-slate-900 dark:text-white">{feature.stat}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{feature.label}</p>
                </div>
                <ArrowRight className="h-5 w-5 text-slate-400 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ + CTA */}
      <section id="section-faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="text-center animate-slide-up">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Frequently asked questions
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Quick answers about appointments, telehealth, insurance, and your health portal.
          </p>
        </div>

        <div className="mt-10 space-y-3 animate-fade-in">
          {HOME_FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.question} className="card-elevated overflow-hidden group">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left cursor-pointer"
                >
                  <span className="font-display text-sm font-bold text-slate-900 sm:text-base dark:text-white">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-brand-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-6 py-4 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-400 animate-slide-up">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Final CTA Banner */}
        <div className="mt-16 overflow-hidden rounded-3xl hero-gradient p-8 text-center text-white shadow-2xl shadow-brand-900/20 sm:p-12 animate-slide-up">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-from)_0%,_transparent_70%)] opacity-30" />
          <div className="relative">
            <h2 className="font-display text-2xl font-extrabold sm:text-4xl">
              Ready to take control of your health?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-brand-100 sm:text-base">
              Join over 50,000 patients experiencing faster appointments, clearer lab results, and genuinely attentive care.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link to="/appointments" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-brand-800 shadow-lg transition-transform hover:scale-105">
                <Calendar className="h-4 w-4" />
                Book Your Visit
              </Link>
              <Link to="/register" className="inline-flex items-center gap-2 rounded-xl border border-brand-400/50 bg-brand-600/30 px-6 py-3 text-sm font-bold text-white backdrop-blur transition-colors hover:bg-brand-600/50">
                Create Free Account
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs font-medium text-brand-200">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                HIPAA compliant
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                12 locations nationwide
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4" />
                24/7 support line
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-4 w-4" />
                Secure messaging
              </span>
            </div>
          </div>
        </div>
      </section>

      <VideoModal open={videoOpen} onClose={() => setVideoOpen(false)} />
    </div>
  );
}