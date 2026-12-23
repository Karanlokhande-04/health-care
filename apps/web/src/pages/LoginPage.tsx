import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Activity, Eye, EyeOff, Lock, PhoneCall, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';

export function LoginPage() {
  const { login, sessionExpiredMsg, clearExpiredMsg } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/queue';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState('');

  useEffect(() => {
    const update = () => {
      setClock(
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date()),
      );
    };
    update();
    const id = setInterval(update, 15_000);
    return () => clearInterval(id);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    clearExpiredMsg();
    setSubmitting(true);
    try {
      await login(email.trim(), password, needsMfa ? totpCode.trim() : undefined);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'MFA_REQUIRED') {
          setNeedsMfa(true);
          setError('Enter the 6-digit code from your authenticator app.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to sign in. Check API connection.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#f5f2ec] lg:grid-cols-12">
      {/* Left Architectural Clinical Rail */}
      <div className="order-2 relative flex flex-col justify-between bg-[#0f2a26] p-8 text-[#f3efe6] lg:order-1 lg:col-span-5 lg:p-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#d97706] text-xl font-extrabold text-[#0f2a26]">
              +
            </span>
            <div>
              <p className="text-sm font-bold tracking-tight text-white">VitalCare OPD</p>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#8cb0a8]">Clinical Workbench</p>
            </div>
          </div>
          <span className="hidden font-mono text-xs tabular-nums text-[#f6cf7f] sm:inline">{clock} IST</span>
        </div>

        <div className="my-10 space-y-5 lg:my-0">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#2b5b53] bg-[#153631] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#9ad5c4]">
            Single-Hospital Operations Ledger
          </p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            Built for the morning rush at an Indian OPD desk.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-[#b7cbc6]">
            Family-safe UHID registration, database-locked token queues, critical vitals triage, immutable prescriptions, and gapless Cash/UPI receipts — backed by PostgreSQL with zero browser PHI storage.
          </p>

          <div className="grid max-w-md grid-cols-3 gap-3 pt-2 text-xs">
            <div className="rounded-lg border border-[#1f443e] bg-[#14332e] p-3">
              <p className="font-mono text-sm font-bold text-[#f6cf7f]">≤15s</p>
              <p className="mt-0.5 text-[11px] text-[#9cb5af]">Walk-in flow</p>
            </div>
            <div className="rounded-lg border border-[#1f443e] bg-[#14332e] p-3">
              <p className="font-mono text-sm font-bold text-[#9ad5c4]">0</p>
              <p className="mt-0.5 text-[11px] text-[#9cb5af]">localStorage PHI</p>
            </div>
            <div className="rounded-lg border border-[#1f443e] bg-[#14332e] p-3">
              <p className="font-mono text-sm font-bold text-white">15m</p>
              <p className="mt-0.5 text-[11px] text-[#9cb5af]">Idle auto-lock</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1f443e] pt-5 text-xs">
          <div className="flex items-center gap-2 text-[#fca5a5]">
            <PhoneCall className="h-4 w-4" />
            <span>Medical Emergency: <strong>108 / 112</strong></span>
          </div>
          <Link to="/status" className="inline-flex items-center gap-1.5 text-[#9cb5af] hover:text-white">
            <Activity className="h-3.5 w-3.5" />
            System Status
          </Link>
        </div>
      </div>

      {/* Right Sign-In Sheet */}
      <div className="order-1 flex items-center justify-center p-6 sm:p-10 lg:order-2 lg:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <h2 className="text-xl font-extrabold tracking-tight text-[#17201e]">Staff Sign-In</h2>
            <p className="mt-1 text-xs text-[#58635f]">
              Use your individual hospital staff credentials. Every chart view and billing edit is recorded in the immutable audit log.
            </p>
          </div>

          <div className="op-card p-6 sm:p-7">
            {sessionExpiredMsg && (
              <div className="mb-4 rounded-md border border-[#ecc88e] bg-[#fdf4e3] px-3 py-2 text-xs font-medium text-[#92400e]">
                {sessionExpiredMsg}
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-md border border-[#f2b8b5] bg-[#fef0ee] px-3 py-2 text-xs font-medium text-[#912018]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-[#24302c]">
                  Staff Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@hospital.local"
                  className="op-input"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-[#24302c]">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="op-input pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6e7975] hover:text-[#17201e]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {needsMfa && (
                <div>
                  <label htmlFor="login-totp" className="mb-1.5 block text-xs font-semibold text-[#24302c]">
                    6-Digit Authenticator Code
                  </label>
                  <input
                    id="login-totp"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    autoFocus
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="op-input text-center font-mono text-base font-bold tracking-[0.3em] tabular-nums"
                  />
                </div>
              )}

              <button type="submit" disabled={submitting} className="op-btn-primary w-full justify-center py-2.5">
                <Lock className="h-4 w-4" />
                {submitting ? 'Signing in…' : needsMfa ? 'Verify & Sign In' : 'Sign In'}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-[#ece7dc] pt-4 text-[11px] text-[#58635f]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0f5c52]" />
              <span>HttpOnly cookie session • CSRF protected • Audited access</span>
            </div>
          </div>

          <p className="mt-4 text-center text-[11px] text-[#6e7975]">
            Forgot your password? Contact your hospital administrator for a one-time session-revoking reset.
          </p>
        </div>
      </div>
    </div>
  );
}
