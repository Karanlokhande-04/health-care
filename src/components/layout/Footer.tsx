import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { useToast } from '@/context/ToastContext';
import { Input, Button } from '@/components/ui';

export function Footer() {
  const [email, setEmail] = useState('');
  const { showToast } = useToast();

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      showToast({ title: 'Enter a valid email', description: 'Please check your email address.', type: 'warning' });
      return;
    }
    showToast({
      title: 'Subscribed to Health Digest',
      description: `Weekly clinician-backed tips will be sent to ${email}.`,
      type: 'success',
    });
    setEmail('');
  };

  return (
    <footer className="border-t border-wellness-200 bg-white dark:border-wellness-800 dark:bg-wellness-950 no-print">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand & Emergency */}
          <div className="lg:col-span-4">
            <Logo size="lg" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-wellness-600 dark:text-wellness-400">
              Modern, connected healthcare built around your life. Seamless appointment booking, board-certified specialists, telehealth, lab insights, and 24/7 emergency response.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
              <Phone className="h-3.5 w-3.5" />
              24/7 Emergency Hotline: <a href="tel:+14155550911" className="underline">+1 (415) 555-0911</a>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-wellness-500 dark:text-wellness-400">
              <ShieldCheck className="h-4 w-4 text-primary-600 dark:text-primary-400" />
              <span>HIPAA-inspired privacy design • Board-certified care</span>
            </div>
          </div>

          {/* Care Links */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-wellness-900 dark:text-white">
                Services
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-wellness-600 dark:text-wellness-400">
                <li><Link to="/services/general-checkup" className="hover:text-primary-700 dark:hover:text-primary-300">General Checkups</Link></li>
                <li><Link to="/services/emergency-care" className="hover:text-primary-700 dark:hover:text-primary-300">Emergency Care</Link></li>
                <li><Link to="/services/mental-health" className="hover:text-primary-700 dark:hover:text-primary-300">Mental Health</Link></li>
                <li><Link to="/services/cardiology" className="hover:text-primary-700 dark:hover:text-primary-300">Cardiology</Link></li>
                <li><Link to="/services/pediatrics" className="hover:text-primary-700 dark:hover:text-primary-300">Pediatrics</Link></li>
                <li><Link to="/services/lab-diagnostics" className="hover:text-primary-700 dark:hover:text-primary-300">Lab & Diagnostics</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-wellness-900 dark:text-white">
                Platform
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-wellness-600 dark:text-wellness-400">
                <li><Link to="/doctors" className="hover:text-primary-700 dark:hover:text-primary-300">Find a Doctor</Link></li>
                <li><Link to="/appointments" className="hover:text-primary-700 dark:hover:text-primary-300">Book Appointment</Link></li>
                <li><Link to="/portal" className="hover:text-primary-700 dark:hover:text-primary-300">Patient Portal</Link></li>
                <li><Link to="/about" className="hover:text-primary-700 dark:hover:text-primary-300">About Us</Link></li>
                <li><Link to="/contact" className="hover:text-primary-700 dark:hover:text-primary-300">Locations & Contact</Link></li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-wellness-900 dark:text-white">
                Flagship
              </h4>
              <ul className="mt-4 space-y-3 text-sm text-wellness-600 dark:text-wellness-400">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
                  <span>450 Wellness Plaza, San Francisco, CA</span>
                </li>
                <li className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
                  <span>Daily 7 AM – 9 PM<br />ER Open 24/7</span>
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-primary-600" />
                  <a href="mailto:care@vitalcareclinic.com" className="hover:text-primary-700">care@vitalcareclinic.com</a>
                </li>
              </ul>
            </div>
          </div>

          {/* Newsletter */}
          <div className="lg:col-span-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-wellness-900 dark:text-white">
              Weekly Health Digest
            </h4>
            <p className="mt-3 text-sm text-wellness-600 dark:text-wellness-400">
              Evidence-based wellness tips, seasonal vaccine alerts, and clinic updates from our physicians.
            </p>
            <form onSubmit={handleSubscribe} className="mt-4 flex gap-2">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1"
                aria-label="Email for newsletter"
              />
              <Button type="submit" size="sm" aria-label="Subscribe">
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-wellness-200 pt-6 text-xs text-wellness-500 sm:flex-row dark:border-wellness-800 dark:text-wellness-400">
          <p>© {new Date().getFullYear()} VitalCare Clinic. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/about" className="hover:text-primary-700 dark:hover:text-primary-300">Privacy Policy</Link>
            <Link to="/about" className="hover:text-primary-700 dark:hover:text-primary-300">Terms of Care</Link>
            <Link to="/contact" className="hover:text-primary-700 dark:hover:text-primary-300">Accessibility</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}