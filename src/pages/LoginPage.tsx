import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles, HeartPulse, Video, Calendar, FileText, Pill } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export function LoginPage() {
  const { login, loginDemo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error || 'Unable to sign in.');
      return;
    }
    showToast({ title: 'Welcome back!', description: 'Signed in to your VitalCare account.', type: 'success' });
    navigate('/portal');
  };

  const handleDemo = () => {
    loginDemo();
    showToast({
      title: 'Signed in as Demo Patient',
      description: 'Explore appointments, lab records, vitals, and refills.',
      type: 'success',
    });
    navigate('/portal');
  };

  const FEATURES = [
    { icon: Calendar, label: 'Appointments', desc: 'Book, reschedule, manage visits' },
    { icon: FileText, label: 'Lab Results', desc: 'Interactive trend charts' },
    { icon: Pill, label: 'Prescriptions', desc: 'One-click refill requests' },
    { icon: Video, label: 'HD Telehealth', desc: 'Encrypted video visits' },
    { icon: HeartPulse, label: 'Vitals Tracking', desc: 'Real-time wellness scores' },
    { icon: ShieldCheck, label: 'Secure Messaging', desc: 'HIPAA-compliant chat' },
  ];

  return (
    <div className="relative">
      {/* Background accents */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-mesh" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl items-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          {/* Left Form */}
          <div className="p-8 sm:p-12 lg:col-span-6">
            <Logo />
            <h1 className="mt-8 font-display text-3xl font-extrabold text-slate-900 dark:text-white">
              Sign in to your account
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Access your appointments, lab results, prescriptions, and telehealth visits.
            </p>

            <button
              type="button"
              onClick={handleDemo}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm font-bold text-brand-800 transition-colors hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300 dark:hover:bg-brand-950 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              1-Click Demo Patient Login
            </button>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-xs font-medium text-slate-400">or with email</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300 animate-slide-up">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="input-label">Email Address</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav.sharma@example.com"
                    className="input-field !pl-10"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="login-password" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
                  <Link to="/forgot-password" className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPwd ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-field !pl-10 !pr-10"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary w-full !py-3">
                Sign In
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              New to VitalCare?{' '}
              <Link to="/register" className="font-bold text-brand-700 hover:underline dark:text-brand-400">
                Create an account
              </Link>
            </p>
          </div>

          {/* Right Showcase Panel */}
          <div className="hidden flex-col justify-between gradient-brand p-10 text-white lg:col-span-6 lg:flex">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
                <ShieldCheck className="h-3.5 w-3.5" />
                Connected Care Portal
              </span>
              <h2 className="mt-6 font-display text-3xl font-extrabold leading-tight">
                Your entire medical journey, organized in one calm place.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-brand-100">
                Review lab trends, request prescription refills in a single click, reschedule visits, and join encrypted video appointments.
              </p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-white/20 bg-slate-950/30 shadow-2xl">
              <video src="/assets/welcome.mp4" autoPlay muted loop playsInline className="aspect-video w-full object-cover" />
            </div>
            <div className="grid grid-cols-3 gap-4 text-center">
              {FEATURES.map((f) => (
                <div key={f.label} className="border-l border-white/20 first:border-0 pl-4">
                  <div className="flex h-10 w-10 mx-auto items-center justify-center rounded-xl bg-white/15">
                    <f.icon className="h-5 w-5" />
                  </div>
                  <p className="mt-2 text-sm font-bold">{f.label}</p>
                  <p className="text-[11px] text-brand-200">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}