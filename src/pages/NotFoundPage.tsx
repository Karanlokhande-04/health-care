import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Home, Search, HeartPulse, Phone, MessageSquare } from 'lucide-react';

export function NotFoundPage() {
  const quickActions = [
    { icon: Home, label: 'Home', href: '/' },
    { icon: HeartPulse, label: 'Services', href: '/services' },
    { icon: Search, label: 'Find Doctor', href: '/doctors' },
    { icon: Phone, label: 'Contact Us', href: '/contact' },
    { icon: MessageSquare, label: 'Live Chat', href: '#' },
    { icon: Compass, label: 'Find Location', href: '/contact#locations' },
  ];

  return (
    <div className="page-container relative min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-16">
      {/* Animated background */}
      <div className="absolute inset-0 -z-10 bg-grid-pattern opacity-30 dark:opacity-10" />
      <div className="absolute inset-0 -z-10 bg-mesh-gradient" />
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-500/20 rounded-full blur-3xl animate-pulse-slow" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent-500/20 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: '2s' }} />

      <div className="w-full max-w-4xl text-center animate-slide-up">
        {/* 404 Animation */}
        <div className="relative mb-8 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
          <div className="relative inline-flex">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-32 h-32 rounded-full border-4 border-brand-200 dark:border-brand-800 animate-spin-slow" />
              <div className="w-40 h-40 rounded-full border-4 border-accent-200 dark:border-accent-800 animate-spin-slow-reverse" />
            </div>
            <div className="relative flex h-48 w-48 items-center justify-center rounded-full bg-gradient-brand">
              <span className="font-display text-5xl sm:text-7xl font-extrabold text-white">404</span>
              <Compass className="absolute -top-2 -right-2 h-10 w-10 text-white/30 rotate-12 animate-pulse" />
            </div>
          </div>
        </div>

        {/* Main Message */}
        <div className="animate-fade-in-up" style={{ animationDelay: '200ms' }}>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mb-4">
            Page not found
          </h1>
          <p className="text-lg text-slate-600 dark:text-slate-300 max-w-xl mx-auto mb-8">
            The page you're looking for may have moved, been removed, or never existed.
            Let's get you back on track.
          </p>
        </div>

        {/* Quick Actions Grid */}
        <div className="animate-fade-in-up" style={{ animationDelay: '300ms' }}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-10">
            {quickActions.map((action, i) => (
              <Link
                key={action.label}
                to={action.href}
                className="card-elevated p-4 sm:p-5 group transition-all hover:shadow-lg hover:-translate-y-1"
                style={{ animationDelay: `${i * 50 + 100}ms` }}
              >
                <div className="w-11 h-11 rounded-xl bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center mb-3 group-hover:bg-brand-500 group-hover:text-white transition-all">
                  <action.icon className="h-5 w-5 text-brand-600 dark:text-brand-400 group-hover:text-white transition-colors" />
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">{action.label}</p>
              </Link>
            ))}
          </div>
        </div>

        {/* Primary CTAs */}
        <div className="animate-fade-in-up flex flex-col sm:flex-row items-center justify-center gap-4" style={{ animationDelay: '400ms' }}>
          <Link to="/" className="btn-primary w-full sm:w-auto !py-3.5">
            <ArrowLeft className="h-5 w-5" />
            Back to Home
          </Link>
          <Link to="/services" className="btn-secondary w-full sm:w-auto !py-3.5">
            Explore Services
            <Compass className="h-5 w-5" />
          </Link>
        </div>

        {/* Help Section */}
        <div className="mt-12 animate-fade-in-up" style={{ animationDelay: '500ms' }}>
          <div className="glass-panel-strong rounded-2xl p-6 sm:p-8 border border-slate-200/50 dark:border-slate-700/50 max-w-lg mx-auto">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-accent-100 dark:bg-accent-900/30 flex items-center justify-center">
                <HeartPulse className="h-5 w-5 text-accent-600 dark:text-accent-400" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Need immediate help?</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              Can't find what you're looking for? Our support team is here to help 24/7.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href="tel:+14155550199"
                className="btn-secondary w-full sm:w-auto flex items-center justify-center gap-2"
              >
                <Phone className="h-4 w-4" />
                Call: +1 (415) 555-0199
              </a>
              <a
                href="mailto:support@vitalcare.demo"
                className="btn-outline w-full sm:w-auto flex items-center justify-center gap-2"
              >
                <MessageSquare className="h-4 w-4" />
                Email Support
              </a>
            </div>
          </div>
        </div>

        {/* Easter egg - floating particles */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10" aria-hidden="true">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="absolute w-2 h-2 rounded-full bg-brand-500/20 animate-float"
              style={{
                left: `${10 + i * 15}%`,
                top: `${20 + (i % 3) * 25}%`,
                animationDelay: `${i * 0.5}s`,
                animationDuration: `${4 + i * 0.5}s`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}