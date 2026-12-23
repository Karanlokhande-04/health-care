import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, Mail, AlertCircle, Lock } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<'email' | 'otp' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  const handleSendCode = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(code);
    setStep('otp');
    showToast({
      title: 'Verification code sent (Demo)',
      description: `Use code ${code} to reset your password.`,
      type: 'info',
    });
  };

  const handleVerifyReset = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otpInput.trim() !== generatedOtp) {
      setError(`Invalid code. Demo verification code is ${generatedOtp}.`);
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    const res = resetPassword(email, newPassword);
    if (!res.ok) {
      setError(res.error || 'Could not reset password.');
      return;
    }
    setStep('done');
    showToast({ title: 'Password updated', description: 'You can now sign in with your new password.', type: 'success' });
  };

  const steps = [
    { label: 'Email', icon: Mail, current: step === 'email', complete: step !== 'email' },
    { label: 'Verify', icon: KeyRound, current: step === 'otp', complete: step === 'done' },
    { label: 'Done', icon: CheckCircle2, current: step === 'done', complete: false },
  ];

  return (
    <div className="page-container relative min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      {/* Animated background */}
      <div className="absolute inset-0 -z-10 bg-grid-pattern opacity-30 dark:opacity-10" />
      <div className="absolute inset-0 -z-10 bg-mesh-gradient" />
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-500/20 rounded-full blur-3xl animate-pulse-slow" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent-500/20 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: '2s' }} />

      <div className="w-full max-w-md animate-slide-up">
        {/* Progress Steps */}
        <div className="flex items-center justify-center gap-4 mb-8 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
          {steps.map((s, i) => (
            <div key={s.label} className="flex flex-col items-center">
              <div className={`relative flex items-center justify-center w-12 h-12 rounded-xl transition-all duration-300 ${
                s.complete ? 'bg-emerald-500 text-white' : s.current ? 'bg-brand-500 text-white ring-4 ring-brand-500/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
              }`}>
                <s.icon className="h-6 w-6" />
              </div>
              <p className={`mt-2 text-xs font-medium ${s.current || s.complete ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500'}`}>
                {s.label}
              </p>
              {i < steps.length - 1 && (
                <div className={`absolute top-6 left-[calc(100%+4px)] w-8 h-0.5 rounded ${s.complete ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
              )}
            </div>
          ))}
        </div>

        {/* Main Card */}
        <div className="glass-panel-strong rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 animate-fade-in-up" style={{ animationDelay: '200ms' }}>
          <div className="text-center mb-8">
            <Logo size="md" />
            {step === 'email' && (
              <>
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Reset your password</h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Enter your registered email and we'll send a 6-digit verification code.
                </p>
              </>
            )}
            {step === 'otp' && (
              <>
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Enter code & new password</h1>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Simulated demo code for <strong className="text-slate-900 dark:text-white">{email}</strong>:{' '}
                  <code className="rounded bg-brand-100 dark:bg-brand-900/30 px-2 py-0.5 font-bold text-brand-700 dark:text-brand-300">{generatedOtp}</code>
                </p>
              </>
            )}
            {step === 'done' && (
              <>
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                  <CheckCircle2 className="h-9 w-9 text-emerald-600 dark:text-emerald-400 animate-scale-in" />
                </div>
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Password updated!</h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  You can now sign in securely with your new password.
                </p>
              </>
            )}
          </div>

          {error && (
            <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300 flex items-start gap-3 animate-slide-up">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              {error}
            </div>
          )}

          {step === 'email' && (
            <form onSubmit={handleSendCode} className="space-y-5" noValidate>
              <div>
                <label htmlFor="reset-email" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">Email Address</label>
                <div className="relative group">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                  <input
                    id="reset-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav.sharma@example.com"
                    className="input-field pl-12"
                  />
                </div>
              </div>
              <button type="submit" className="btn-primary w-full !py-3.5">
                <span className="flex items-center justify-center gap-2">
                  Send Verification Code
                  <ArrowLeft className="h-5 w-5 -rotate-180" />
                </span>
              </button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={handleVerifyReset} className="space-y-5" noValidate>
              <div>
                <label htmlFor="otp" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">6-Digit Code</label>
                <div className="relative group">
                  <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                  <input
                    id="otp"
                    type="text"
                    required
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="000000"
                    className="input-field pl-12 tracking-widest text-center sm:text-left"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="new-password" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">New Password</label>
                <div className="relative group">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                  <input
                    id="new-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    className="input-field pl-12"
                  />
                </div>
              </div>
              <button type="submit" className="btn-primary w-full !py-3.5">
                <span className="flex items-center justify-center gap-2">
                  Update Password
                  <Lock className="h-5 w-5" />
                </span>
              </button>
            </form>
          )}

          {step === 'done' && (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="btn-primary w-full !py-3.5"
            >
              <span className="flex items-center justify-center gap-2">
                Go to Sign In
                <ArrowLeft className="h-5 w-5 -rotate-180" />
              </span>
            </button>
          )}

          <Link
            to="/login"
            className="mt-6 block text-center text-sm font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 underline underline-offset-2"
          >
            <ArrowLeft className="h-4 w-4 inline-block mr-1" />
            Back to Sign In
          </Link>
        </div>

        {/* Security note */}
        <div className="mt-6 animate-fade-in-up" style={{ animationDelay: '400ms' }}>
          <div className="card-elevated p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center">
                <Lock className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400">
                <p className="font-medium text-slate-900 dark:text-white mb-1">Your security matters</p>
                <p>We use bank-grade encryption. Your password is never stored in plain text. The demo code above is only shown for testing purposes.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}