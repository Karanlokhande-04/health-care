import { Link } from 'react-router-dom';
import { Award, Calendar, HeartHandshake, ShieldCheck, Star, Users, Brain, Stethoscope, Microscope, Zap, CheckCircle2, TrendingUp, Globe, Building2, HeartPulse, Clock, Video, Mail, Phone, MapPin, ArrowRight } from 'lucide-react';
import { CLINIC_LOCATIONS } from '@/data/seedData';
import { useState, useRef, useEffect } from 'react';

export function AboutPage() {
  const [animatedSections, setAnimatedSections] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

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

  const VALUES = [
    {
      icon: HeartHandshake,
      title: 'Patient-First Empathy',
      desc: 'Longer unhurried consultations, plain-language lab explanations, and compassionate follow-through after every visit.',
      gradient: 'gradient-rose',
      stat: '98%',
      statLabel: 'Patient trust score',
    },
    {
      icon: ShieldCheck,
      title: 'Evidence-Based Medicine',
      desc: 'Every physician is board-certified and follows up-to-date clinical guidelines backed by CAP-accredited diagnostics.',
      gradient: 'gradient-teal',
      stat: '100%',
      statLabel: 'Board-certified physicians',
    },
    {
      icon: Users,
      title: 'Connected Technology',
      desc: 'Seamless scheduling, real-time vitals tracking, prescription refills, and encrypted telehealth—built into one clean portal.',
      gradient: 'gradient-sky',
      stat: '< 60s',
      statLabel: 'Avg booking time',
    },
    {
      icon: Brain,
      title: 'Integrated Mental Health',
      desc: 'Licensed therapists and psychiatrists available for same-day video or in-person sessions, no referral needed.',
      gradient: 'gradient-purple',
      stat: '24/7',
      statLabel: 'Crisis support line',
    },
    {
      icon: Stethoscope,
      title: 'Preventive-First Approach',
      desc: 'Proactive wellness screenings, personalized care plans, and continuous monitoring to catch issues early.',
      gradient: 'gradient-emerald',
      stat: '92%',
      statLabel: 'Wellness index avg.',
    },
    {
      icon: Microscope,
      title: 'Advanced Diagnostics',
      desc: 'On-site lab, imaging, and pathology with same-day results delivered to your secure patient portal.',
      gradient: 'gradient-indigo',
      stat: '4 hrs',
      statLabel: 'Avg lab turnaround',
    },
  ];

  const ACCREDITATIONS = [
    { icon: Award, label: 'Joint Commission Accredited', desc: 'Gold standard in healthcare quality' },
    { icon: ShieldCheck, label: 'CAP-Certified Laboratories', desc: 'College of American Pathologists' },
    { icon: Star, label: '4.9/5 Patient Satisfaction', desc: 'From 4,900+ verified reviews' },
    { icon: Users, label: '50,000+ Active Patients', desc: 'Across 12 locations nationwide' },
    { icon: TrendingUp, label: '94% First-Visit Resolution', desc: 'No repeat visits for same issue' },
    { icon: Globe, label: 'HIPAA & SOC 2 Type II', desc: 'Bank-grade data protection' },
  ];

  const LEADERSHIP = [
    { name: 'Dr. Sarah Chen', role: 'Chief Medical Officer', specialty: 'Internal Medicine', education: 'Harvard Medical School', initials: 'SC', gradient: 'gradient-teal' },
    { name: 'Dr. Michael Torres', role: 'Chief of Emergency Medicine', specialty: 'Emergency Medicine', education: 'Johns Hopkins University', initials: 'MT', gradient: 'gradient-rose' },
    { name: 'Dr. Priya Nair', role: 'Director of Behavioral Health', specialty: 'Psychiatry', education: 'Stanford University', initials: 'PN', gradient: 'gradient-purple' },
    { name: 'Dr. James Park', role: 'Chief Innovation Officer', specialty: 'Preventive Cardiology', education: 'UCSF Medical School', initials: 'JP', gradient: 'gradient-sky' },
  ];

  return (
    <div className="relative">
      {/* Background accents */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-mesh" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      {/* INTRO / HERO */}
      <section id="section-hero" className="relative border-b border-slate-200/70 bg-gradient-to-b from-brand-50/70 via-white to-slate-50 py-16 sm:py-24 dark:border-slate-800 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-brand-300/20 blur-3xl animate-pulse-soft dark:bg-brand-600/15" />
          <div className="absolute -bottom-40 -left-40 h-80 w-80 rounded-full bg-wellness-300/20 blur-3xl animate-pulse-soft dark:bg-wellness-600/15" style={{ animationDelay: '1s' }} />
        </div>

        <div className={`mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8 ${isSectionAnimated('section-hero') ? 'animate-slide-up' : 'opacity-0'}`}>
          <div className="lg:col-span-7">
            <span className="badge-brand inline-block animate-slide-right">
              <HeartPulse className="h-3.5 w-3.5" />
              About VitalCare Clinic
            </span>
            <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white animate-slide-up" style={{ animationDelay: '100ms' }}>
              Healthcare designed with{' '}
              <span className="bg-gradient-to-r from-brand-700 via-brand-600 to-emerald-600 bg-clip-text text-transparent dark:from-brand-400 dark:via-brand-300 dark:to-emerald-300">
                warmth, science, and speed.
              </span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 animate-slide-up" style={{ animationDelay: '200ms' }}>
              We founded VitalCare Clinic to replace fragmented, stressful hospital visits with a calm, connected healthcare experience. From annual preventive bloodwork to 24/7 emergency response and confidential mental health care, every touchpoint revolves around clarity and trust.
            </p>

            {/* Trust indicators */}
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-slate-600 dark:text-slate-400 animate-fade-in" style={{ animationDelay: '300ms' }}>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                All physicians board-certified
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Joint Commission accredited
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                60-second online booking
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Video className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                Encrypted HD telehealth
              </span>
            </div>

            <div className="mt-7 flex flex-wrap gap-3 animate-slide-right" style={{ animationDelay: '400ms' }}>
              <Link to="/appointments" className="btn-primary !px-6 !py-3">
                <Calendar className="h-4 w-4" />
                Book a Visit
              </Link>
              <Link to="/doctors" className="btn-secondary !px-6 !py-3">
                Meet Our Team
                <Users className="h-4 w-4" />
              </Link>
              <Link to="/contact" className="btn-ghost !px-6 !py-3">
                Contact Us
                <Mail className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 animate-scale-in" style={{ animationDelay: '300ms' }}>
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-2xl shadow-brand-900/15 dark:border-slate-700/80">
              <video
                src="/assets/welcome.mp4"
                controls
                playsInline
                className="aspect-video w-full object-cover"
                poster="/assets/clinic-poster.jpg"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/10 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-300">Welcome to VitalCare</p>
                <p className="text-sm font-medium">Watch our clinic tour & meet the team</p>
              </div>
            </div>

            {/* Floating stat cards */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                { value: '12', label: 'Locations', icon: Building2, color: 'text-brand-600' },
                { value: '45+', label: 'Specialists', icon: Users, color: 'text-emerald-600' },
                { value: '24/7', label: 'Availability', icon: Clock, color: 'text-rose-600' },
                { value: '92%', label: 'Wellness Avg', icon: TrendingUp, color: 'text-indigo-600' },
              ].map((stat, i) => (
                <div key={stat.label} className="card-surface p-3 animate-slide-up" style={{ animationDelay: `${500 + i * 100}ms` }}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</span>
                    <stat.icon className={`h-4 w-4 ${stat.color}`} />
                  </div>
                  <p className="font-display text-xl font-extrabold text-slate-900 dark:text-white">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* MISSION & VALUES */}
      <section id="section-values" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="text-center animate-slide-up">
          <span className="badge-brand">Our Philosophy</span>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
            Six pillars that guide every decision
          </h2>
          <p className="mt-2 max-w-2xl mx-auto text-sm text-slate-600 dark:text-slate-400">
            Not marketing slogans—these are the measurable standards we hold ourselves to every day.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {VALUES.map((val, index) => {
            const Icon = val.icon;
            return (
              <div
                key={val.title}
                className={`group card-elevated p-7 relative overflow-hidden ${isSectionAnimated('section-values') ? 'animate-slide-up' : 'opacity-0'}`}
                style={{ animationDelay: `${index * 80}ms` }}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-transparent via-brand-50/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg">
                  <Icon className="h-6 w-6" />
                </div>
                <div className="relative mt-5">
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{val.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{val.desc}</p>
                </div>
                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="text-right">
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{val.stat}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{val.statLabel}</p>
                  </div>
                  <CheckCircle2 className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Accreditations */}
        <div className="mt-14 animate-fade-in" style={{ animationDelay: '600ms' }}>
          <h3 className="font-display text-xl font-bold text-center text-slate-900 dark:text-white mb-8">
            Accreditations & Recognition
          </h3>
          <div className="rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-6 text-center sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {ACCREDITATIONS.map((b) => {
                const Icon = b.icon;
                return (
                  <div key={b.label} className="flex flex-col items-center gap-2 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                      <Icon className="h-6 w-6" />
                    </div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{b.label}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">{b.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* MEDICAL LEADERSHIP */}
      <section id="section-leadership" className="border-y border-slate-200/70 bg-brand-50/40 py-16 sm:py-24 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center animate-slide-up">
            <span className="badge-brand">Clinical Leadership</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Physicians guiding care standards
            </h2>
            <p className="mt-2 max-w-2xl mx-auto text-sm text-slate-600 dark:text-slate-400">
              Our leadership team sets clinical protocols, reviews quality metrics, and ensures every patient receives evidence-based, compassionate care.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {LEADERSHIP.map((leader, index) => (
              <div key={leader.name} className="card-elevated p-6 text-center group animate-slide-up" style={{ animationDelay: `${index * 100}ms` }}>
                <div className={`mx-auto relative flex h-24 w-24 items-center justify-center rounded-2xl bg-gradient-to-br text-3xl font-extrabold text-white shadow-xl ${leader.gradient}`}>
                  {leader.initials}
                  <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand-700 dark:bg-slate-900 dark:text-brand-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">{leader.name}</h3>
                <p className="text-xs font-semibold text-brand-700 dark:text-brand-400">{leader.role}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{leader.specialty}</p>
                <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{leader.education}</p>
                <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    4.9 (2,100+)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Video className="h-3 w-3" />
                    Telehealth
                  </span>
                </div>
                <Link to="/appointments" className="btn-primary mt-4 w-full !py-2 !text-xs">
                  View Availability
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LOCATIONS */}
      <section id="section-locations" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="text-center animate-slide-up">
          <span className="badge-brand">Our Locations</span>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
            12 clinics nationwide, all connected
          </h2>
          <p className="mt-2 max-w-2xl mx-auto text-sm text-slate-600 dark:text-slate-400">
            Same electronic health record, same quality standards, same compassionate team—wherever you go.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {CLINIC_LOCATIONS.map((loc, index) => (
            <div key={loc.id} className="card-elevated p-5 group animate-slide-up" style={{ animationDelay: `${index * 60}ms` }}>
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                    {loc.services[0] || 'Clinic'}
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">{loc.name}</h3>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  <MapPin className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{loc.address}</p>
              <div className="mt-3 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" />
                  {loc.phone}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {loc.services.map((svc) => (
                  <span key={svc} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {svc}
                  </span>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <Link to="/appointments" className="btn-secondary w-full justify-center !py-2 !text-xs">
                  Book at this location
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section id="section-cta" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="overflow-hidden rounded-3xl hero-gradient p-8 text-center text-white shadow-2xl shadow-brand-900/20 sm:p-12 animate-slide-up">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-from)_0%,_transparent_70%)] opacity-30" />
          <div className="relative">
            <h2 className="font-display text-2xl font-extrabold sm:text-4xl">
              Ready to experience healthcare that puts you first?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-brand-100 sm:text-base">
              Join over 50,000 patients who trust VitalCare for faster appointments, clearer results, and genuinely attentive care.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link to="/appointments" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-brand-800 shadow-lg transition-transform hover:scale-105">
                <Calendar className="h-4 w-4" />
                Book Your First Visit
              </Link>
              <Link to="/contact" className="inline-flex items-center gap-2 rounded-xl border border-brand-400/50 bg-brand-600/30 px-6 py-3 text-sm font-bold text-white backdrop-blur transition-colors hover:bg-brand-600/50">
                <Mail className="h-4 w-4" />
                Contact Our Team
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
    </div>
  );
}