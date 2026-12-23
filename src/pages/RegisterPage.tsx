import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, User, Shield, Zap, HeartPulse, Globe } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const featureItemsRef = useRef<HTMLLIElement[]>([]);

  const strength =
    (password.length >= 8 ? 1 : 0) +
    (/[A-Z]/.test(password) ? 1 : 0) +
    (/[0-9]/.test(password) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(password) ? 1 : 0);

  const strengthLabel = ['', 'Weak', 'Fair', 'Good', 'Strong'][strength];
  const strengthColors = ['bg-slate-200', 'bg-rose-500', 'bg-amber-500', 'bg-teal-500', 'bg-emerald-500'];
  const strengthColor = strengthColors[strength];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    const res = register({ fullName, email, phone, password });
    if (!res.ok) {
      setError(res.error || 'Could not create account.');
      return;
    }
    showToast({
      title: `Welcome to VitalCare, ${fullName.split(' ')[0]}!`,
      description: 'Your patient account is ready.',
      type: 'success',
    });
    setSubmitted(true);
    setTimeout(() => navigate('/portal'), 1500);
  };

  const features = [
    { icon: Zap, title: 'Instant Bookings', desc: 'Real-time availability for in-person & HD video visits' },
    { icon: HeartPulse, title: 'Health Dashboard', desc: '6-month vitals trends, wellness scores & insights' },
    { icon: Shield, title: 'Secure Records', desc: 'Encrypted lab reports, prescriptions & visit summaries' },
    { icon: Globe, title: 'Telehealth Ready', desc: 'One-click encrypted video consultations from anywhere' },
    { icon: CheckCircle2, title: 'Rx Refills', desc: '1-tap prescription renewals with pharmacy notifications' },
    { icon: HeartPulse, title: 'Emergency Access', desc: '24/7 triage tracking & priority dispatch coordination' },
  ];

  return (
    <div className="page-container relative min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      {/* Animated background mesh */}
      <div className="absolute inset-0 -z-10 bg-grid-pattern opacity-30 dark:opacity-10" />
      <div className="absolute inset-0 -z-10 bg-mesh-gradient" />
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-500/20 rounded-full blur-3xl animate-pulse-slow" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent-500/20 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: '2s' }} />

      <div className="w-full max-w-7xl">
        {/* Header */}
        <div className="text-center mb-10 animate-slide-up" style={{ animationDelay: '100ms' }}>
          <div className="mx-auto mb-6"><Logo size="lg" /></div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Create your <span className="gradient-text-brand">VitalCare</span> account
          </h1>
          <p className="mt-4 text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            Join 50,000+ patients. Free portal access for instant bookings, labs, telehealth & wellness tracking.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Registration Form */}
          <div className="lg:col-span-7 animate-slide-up" style={{ animationDelay: '200ms' }} ref={cardRef}>
            <div className="glass-panel-strong rounded-3xl p-8 sm:p-10 border border-slate-200/50 dark:border-slate-700/50">
              {submitted ? (
                <div className="text-center py-12 animate-fade-in-up">
                  <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-900/30 mb-6">
                    <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-2">
                    Account Created!
                  </h2>
                  <p className="text-slate-600 dark:text-slate-400 mb-6">
                    Welcome to VitalCare, {fullName.split(' ')[0]}! Redirecting to your portal...
                  </p>
                  <div className="flex justify-center gap-2">
                    {[1,2,3].map(i => (
                      <div key={i} className="w-2 h-2 rounded-full bg-brand-500 animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {error && (
                    <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300 animate-slide-up">
                      {error}
                    </div>
                  )}

                  <form ref={formRef} onSubmit={handleSubmit} className="space-y-5" noValidate>
                    <div className="animate-fade-in-up" style={{ animationDelay: '100ms' }}>
                      <label htmlFor="fullName" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
                      <div className="relative group">
                        <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                        <input
                          id="fullName"
                          type="text"
                          required
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your full name"
                          className="input-field pl-12"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 animate-fade-in-up" style={{ animationDelay: '150ms' }}>
                      <div>
                        <label htmlFor="email" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">Email</label>
                        <div className="relative group">
                          <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                          <input
                            id="email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="input-field pl-12"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="phone" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">Phone</label>
                        <div className="relative group">
                          <Phone className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                          <input
                            id="phone"
                            type="tel"
                            required
                            autoComplete="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="+1 (415) 555-0190"
                            className="input-field pl-12"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="animate-fade-in-up" style={{ animationDelay: '200ms' }}>
                      <label htmlFor="password" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
                      <div className="relative group">
                        <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                        <input
                          id="password"
                          type={showPwd ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create a strong password"
                          className="input-field pl-12 pr-12"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer transition-colors"
                          aria-label="Toggle password visibility"
                        >
                          {showPwd ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                        </button>
                      </div>
                      {password.length > 0 && (
                        <div className="mt-3 animate-fade-in-up" style={{ animationDelay: '50ms' }}>
                          <div className="flex gap-1.5">
                            {[1, 2, 3, 4].map((lvl) => (
                              <div
                                key={lvl}
                                className={`h-2 flex-1 rounded-full transition-all duration-300 ${
                                  lvl <= strength ? strengthColor : 'bg-slate-200 dark:bg-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                          <p className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">Strength: {strengthLabel}</p>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="btn-primary w-full !py-4 text-base font-semibold animate-fade-in-up group"
                      style={{ animationDelay: '250ms' }}
                    >
                      <span className="flex items-center justify-center gap-2">
                        Create Free Account
                        <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </button>
                  </form>

                  <p className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400 animate-fade-in-up" style={{ animationDelay: '300ms' }}>
                    Already have an account?{' '}
                    <Link to="/login" className="font-bold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 underline underline-offset-2">
                      Sign in
                    </Link>
                  </p>
                </>
              )}
            </div>

            {/* Trust indicators */}
            <div className="mt-6 grid grid-cols-3 gap-4 animate-fade-in-up" style={{ animationDelay: '400ms' }}>
              {[
                { icon: Shield, label: 'HIPAA Compliant', desc: 'Bank-grade encryption' },
                { icon: HeartPulse, label: 'Clinical Grade', desc: 'Hospital-standard care' },
                { icon: Globe, label: '24/7 Access', desc: 'Portal & telehealth anytime' },
              ].map((item, i) => (
                <div
                  key={item.label}
                  className="card-elevated p-4 text-center group"
                  style={{ animationDelay: `${i * 100}ms` }}
                >
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 mb-3 group-hover:scale-110 transition-transform">
                    <item.icon className="h-6 w-6" />
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-white text-sm">{item.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Features Panel */}
          <div className="lg:col-span-5 animate-slide-right" style={{ animationDelay: '300ms' }}>
            <div className="glass-panel-strong rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 h-full">
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 rounded-xl bg-gradient-brand text-white flex items-center justify-center">
                  <Zap className="h-5 w-5" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Included Free</h2>
              </div>

              <ul className="space-y-4" role="list">
                {features.map((feature, i) => (
                  <li
                    key={feature.title}
                    ref={(el) => { featureItemsRef.current[i] = el!; }}
                    className="flex items-start gap-4 group animate-fade-in-up opacity-0"
                    style={{ animationDelay: `${i * 100 + 200}ms` }}
                  >
                    <div className="flex-shrink-0 w-11 h-11 rounded-xl bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 flex items-center justify-center group-hover:scale-110 group-hover:bg-brand-500 group-hover:text-white transition-all">
                      <feature.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white text-sm">{feature.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{feature.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-8 pt-6 border-t border-slate-200/50 dark:border-slate-700/50 animate-fade-in-up" style={{ animationDelay: '800ms' }}>
                <p className="text-sm text-slate-600 dark:text-slate-400 text-center">
                  No credit card required · Cancel anytime · Your data stays yours
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}