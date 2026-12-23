import { useState, useRef, useEffect } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send, Ticket, ShieldCheck, Users, Video, Calendar, Building2, ArrowRight } from 'lucide-react';
import { useClinic } from '@/context/ClinicContext';
import { useToast } from '@/context/ToastContext';
import { CLINIC_LOCATIONS } from '@/data/seedData';
import { Link } from 'react-router-dom';

export function ContactPage() {
  const { contactMessages, submitContactForm } = useClinic();
  const { showToast } = useToast();

  const [selectedLocId, setSelectedLocId] = useState(CLINIC_LOCATIONS[0].id);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('Appointment Help');
  const [message, setMessage] = useState('');
  const [lastTicket, setLastTicket] = useState<string | null>(null);
  const [animatedSections, setAnimatedSections] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

  const loc = CLINIC_LOCATIONS.find((l) => l.id === selectedLocId) || CLINIC_LOCATIONS[0];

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      showToast({ title: 'Please fill required fields', type: 'warning' });
      return;
    }
    const ticket = submitContactForm({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      topic,
      message: message.trim(),
    });
    setLastTicket(ticket.ticketId);
    setName('');
    setEmail('');
    setPhone('');
    setMessage('');
    showToast({
      title: `Message received (${ticket.ticketId})`,
      description: 'Our patient care team typically responds within 2 business hours.',
      type: 'success',
    });
  };

  const CONTACT_METHODS = [
    { icon: Phone, label: 'Call Patient Care', value: '1-800-VITAL-CARE', desc: '24/7 • Avg wait < 2 min', color: 'text-sky-600', bg: 'bg-sky-50 dark:bg-sky-950/30' },
    { icon: Video, label: 'Video Support', value: 'portal.vitalcare.com/support', desc: 'Face-to-face with care team', color: 'text-purple-600', bg: 'bg-purple-50 dark:bg-purple-950/30' },
    { icon: Mail, label: 'Secure Messaging', value: 'messages.vitalcare.com', desc: 'HIPAA-compliant, in your portal', color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-950/30' },
    { icon: Calendar, label: 'Walk-in Hours', value: 'Mon-Fri 8am-8pm, Sat 9am-5pm', desc: 'No appointment needed', color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-950/30' },
  ];

  const TOPICS = [
    'Appointment Help',
    'Insurance & Billing',
    'Lab Results Inquiry',
    'Prescription Refill',
    'Medical Records Request',
    'General Feedback',
    'Complaint or Concern',
    'Telehealth Technical Support',
  ];

  return (
    <div className="relative">
      {/* Background accents */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-mesh" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl animate-slide-up">
          <span className="badge-brand inline-block">
            <Users className="h-3.5 w-3.5" />
            We&rsquo;re Here to Help
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
            Contact &amp; clinic locations
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            Questions about appointments, insurance, lab orders, or prescriptions? Reach our care team or visit any nearby clinic.
          </p>
        </div>

        {/* Quick Contact Methods */}
        <section id="section-contact-methods" className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CONTACT_METHODS.map((method, index) => {
            const Icon = method.icon;
            return (
              <div
                key={method.label}
                className={`group card-elevated p-5 ${isSectionAnimated('section-contact-methods') ? 'animate-slide-up' : 'opacity-0'} ${method.bg}`}
                style={{ animationDelay: `${index * 80}ms` }}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/80 dark:bg-slate-800/80">
                  <Icon className={`h-5 w-5 ${method.color}`} />
                </div>
                <h3 className="mt-4 font-display text-sm font-bold text-slate-900 dark:text-white">{method.label}</h3>
                <p className="mt-1 font-medium text-slate-700 dark:text-slate-300">{method.value}</p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{method.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Location Switcher */}
        <section id="section-locations" className="mt-10">
          <div className="flex items-center justify-between animate-slide-up">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Select a clinic</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{CLINIC_LOCATIONS.length} locations • Same EHR • Same quality</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-600/20 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-400/25">
              <Building2 className="h-3.5 w-3.5" />
              {CLINIC_LOCATIONS.length} clinics nationwide
            </span>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {CLINIC_LOCATIONS.map((c, index) => {
              const active = c.id === loc.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedLocId(c.id)}
                  className={`group card-elevated p-5 text-left transition-all cursor-pointer relative overflow-hidden ${active ? 'border-brand-600 bg-brand-50/60 shadow-sm ring-2 ring-brand-500/20 dark:border-brand-500 dark:bg-brand-950/30' : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900'} ${isSectionAnimated('section-locations') ? 'animate-slide-up' : 'opacity-0'}`}
                  style={{ animationDelay: `${index * 60}ms` }}
                  aria-pressed={active}
                >
                  {active && (
                    <div className="absolute inset-0 bg-gradient-to-r from-brand-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                  <div className="relative flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${active ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                      <Clock className="h-3 w-3" />
                      ~{c.waitMinutes} min wait
                    </span>
                    <MapPin className={`h-4 w-4 transition-colors ${active ? 'text-brand-700' : 'text-slate-400 group-hover:text-brand-600'}`} />
                  </div>
                  <h2 className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-brand-700 dark:group-hover:text-brand-300 transition-colors">
                    {c.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {c.address}, {c.city}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {c.services.slice(0, 4).map((s) => (
                      <span key={s} className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${active ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                        {s}
                      </span>
                    ))}
                    {c.services.length > 4 && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        +{c.services.length - 4} more
                      </span>
                    )}
                  </div>
                  {active && (
                    <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-brand-700 dark:text-brand-300 animate-fade-in">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Selected</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Form + Selected Location Details & Map */}
        <section id="section-form-map" className="mt-10 grid gap-8 lg:grid-cols-12">
          <div className="card-elevated p-6 sm:p-8 lg:col-span-6 animate-slide-right">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Send us a message</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Creates a tracked support ticket saved to your session.</p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                <Ticket className="h-5 w-5" />
              </div>
            </div>

            {lastTicket && (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 animate-scale-in">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Ticket <strong>{lastTicket}</strong> received! We&rsquo;ll reply shortly.</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="input-label">Full Name <span className="text-rose-500" aria-hidden="true">*</span></label>
                  <input
                    id="name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="input-field"
                    autoComplete="name"
                  />
                </div>
                <div>
                  <label htmlFor="email" className="input-label">Email <span className="text-rose-500" aria-hidden="true">*</span></label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input-field"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="phone" className="input-label">Phone</label>
                  <input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (415) 555-0100"
                    className="input-field"
                    autoComplete="tel"
                  />
                </div>
                <div>
                  <label htmlFor="topic" className="input-label">Topic</label>
                  <select
                    id="topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="input-field"
                  >
                    {TOPICS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="message" className="input-label">Message <span className="text-rose-500" aria-hidden="true">*</span></label>
                <textarea
                  id="message"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can our care team assist you? Please include any relevant details..."
                  className="input-field"
                />
              </div>

              <button type="submit" className="btn-primary w-full sm:w-auto">
                <Send className="h-4 w-4" />
                Send Message
              </button>
            </form>

            {contactMessages.length > 0 && (
              <div className="mt-8 border-t border-slate-100 pt-6 dark:border-slate-800 animate-fade-in">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Ticket className="h-3.5 w-3.5 text-brand-600" />
                  Your Recent Support Tickets ({contactMessages.length})
                </h3>
                <div className="mt-3 space-y-2">
                  {contactMessages.slice(0, 3).map((m) => (
                    <div key={m.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                      <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                        <span>{m.ticketId} &bull; {m.topic}</span>
                        <span className={`uppercase text-xs ${m.status === 'received' ? 'text-sky-600' : m.status === 'in-review' ? 'text-amber-600' : 'text-emerald-600'} dark:text-brand-400`}>{m.status}</span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-slate-500 dark:text-slate-400">{m.message}</p>
                      <p className="mt-1 text-[10px] text-slate-400">{new Date(m.createdAt).toLocaleDateString()}</p>
                    </div>
                  ))}
                  {contactMessages.length > 3 && (
                    <Link to="/portal" className="btn-ghost text-xs w-full justify-center">
                      View all {contactMessages.length} tickets
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-6 lg:col-span-6 animate-slide-up">
            <div className="card-elevated p-6">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">{loc.name}</h3>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                    <Building2 className="h-3 w-3" />
                    {loc.services[0] || 'Clinic'}
                  </span>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  <MapPin className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-5 space-y-4 text-sm text-slate-600 dark:text-slate-300">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">Address</p>
                    <p>{loc.address}, {loc.city}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-300">
                    <Phone className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">Phone</p>
                    <a href={`tel:${loc.phone}`} className="hover:text-brand-700 font-medium">{loc.phone}</a>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">Email</p>
                    <a href={`mailto:${loc.email}`} className="hover:text-brand-700">{loc.email}</a>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">Hours</p>
                    <p>{loc.hours}</p>
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
                <Link to="/appointments" className="btn-primary w-full justify-center">
                  <Calendar className="h-4 w-4" />
                  Book at This Location
                </Link>
              </div>
            </div>

            <div className="flex-1 overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-sm min-h-[400px] dark:border-slate-800 dark:bg-slate-900 relative">
              <iframe
                key={loc.id}
                title={`Map of ${loc.name}`}
                src={loc.mapEmbedUrl}
                width="100%"
                height="100%"
                style={{ border: 0, minHeight: 400 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <div className="absolute bottom-4 right-4 z-10">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loc.name}, ${loc.address}, ${loc.city}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary shadow-lg"
                >
                  <MapPin className="h-4 w-4" />
                  Open in Google Maps
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Emergency & After-Hours Info */}
        <section id="section-emergency" className="mt-12 animate-slide-up">
          <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-6 sm:p-8 dark:border-rose-900/40 dark:bg-rose-950/30">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Emergency &amp; After-Hours Care</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  For life-threatening emergencies, call <strong>911</strong> immediately or go to the nearest ER.
                </p>
                <div className="mt-4 flex flex-wrap gap-4 text-sm">
                  <a href="tel:1800VITALCARE" className="inline-flex items-center gap-1.5 font-semibold text-rose-700 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-200">
                    <Phone className="h-4 w-4" />
                    24/7 Nurse Line: 1-800-VITAL-CARE
                  </a>
                  <Link to="/services/emergency-care" className="inline-flex items-center gap-1.5 font-semibold text-rose-700 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-200">
                    <ArrowRight className="h-4 w-4" />
                    Emergency Services Info
                  </Link>
                  <Link to="/portal" className="inline-flex items-center gap-1.5 font-semibold text-rose-700 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-200">
                    <Video className="h-4 w-4" />
                    Urgent Telehealth Visit
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}