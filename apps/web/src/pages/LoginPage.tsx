import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Lock, PhoneCall, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';

export function LoginPage() {
  const { login, sessionExpiredMsg, clearExpiredMsg } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/queue';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-5 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-teal-700 text-white font-bold text-lg">
            +
          </div>
          <h1 className="mt-3 text-lg font-bold tracking-tight text-slate-900">
            VitalCare OPD Workbench
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Authorized Hospital Staff Sign-In
          </p>
        </div>

        <div className="op-card p-6">
          {sessionExpiredMsg && (
            <div className="mb-4 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {sessionExpiredMsg}
            </div>
          )}

          {error && (
            <div className="mb-4 rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-slate-700">
                Staff Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@hospital.local"
                className="op-input"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1 block text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="op-input"
              />
            </div>

            {needsMfa && (
              <div>
                <label htmlFor="login-totp" className="mb-1 block text-xs font-medium text-slate-700">
                  6-Digit Authenticator Code
                </label>
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="op-input tabular-nums tracking-widest text-center font-semibold"
                />
              </div>
            )}

            <button type="submit" disabled={submitting} className="op-btn-primary w-full justify-center">
              <Lock className="h-3.5 w-3.5" />
              {submitting ? 'Signing in…' : needsMfa ? 'Verify & Sign In' : 'Sign In'}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
            <span>HttpOnly cookie session • 15-min idle lock • Audited access</span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          <PhoneCall className="h-3.5 w-3.5" />
          <span>Emergency Helpline: <strong>108 / 112</strong></span>
        </div>
      </div>
    </div>
  );
}
