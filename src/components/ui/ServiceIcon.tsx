import {
  Activity,
  Baby,
  Brain,
  FlaskConical,
  HeartPulse,
  ShieldCheck,
  Siren,
  Stethoscope,
} from 'lucide-react';
import type { HealthcareService } from '@/types/healthcare';

const ICON_MAP = {
  Stethoscope,
  Siren,
  Brain,
  HeartPulse,
  Baby,
  FlaskConical,
  Activity,
  ShieldCheck,
};

export function ServiceIcon({ name, className = 'h-6 w-6' }: { name: string; className?: string }) {
  const Icon = ICON_MAP[name as keyof typeof ICON_MAP] || Stethoscope;
  return <Icon className={className} />;
}

export const ACCENT_STYLES: Record<
  HealthcareService['accent'],
  {
    iconBg: string;
    iconText: string;
    badgeBg: string;
    ring: string;
    softBg: string;
    gradient: string;
  }
> = {
  teal: {
    iconBg: 'bg-teal-100 dark:bg-teal-950/70',
    iconText: 'text-teal-700 dark:text-teal-300',
    badgeBg: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
    ring: 'hover:border-teal-300 dark:hover:border-teal-700',
    softBg: 'bg-teal-50/70 dark:bg-teal-950/30',
    gradient: 'from-teal-600 to-emerald-600',
  },
  rose: {
    iconBg: 'bg-rose-100 dark:bg-rose-950/70',
    iconText: 'text-rose-600 dark:text-rose-300',
    badgeBg: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    ring: 'hover:border-rose-300 dark:hover:border-rose-700',
    softBg: 'bg-rose-50/70 dark:bg-rose-950/30',
    gradient: 'from-rose-600 to-red-600',
  },
  indigo: {
    iconBg: 'bg-indigo-100 dark:bg-indigo-950/70',
    iconText: 'text-indigo-600 dark:text-indigo-300',
    badgeBg: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    ring: 'hover:border-indigo-300 dark:hover:border-indigo-700',
    softBg: 'bg-indigo-50/70 dark:bg-indigo-950/30',
    gradient: 'from-indigo-600 to-violet-600',
  },
  amber: {
    iconBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconText: 'text-amber-700 dark:text-amber-300',
    badgeBg: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    ring: 'hover:border-amber-300 dark:hover:border-amber-700',
    softBg: 'bg-amber-50/70 dark:bg-amber-950/30',
    gradient: 'from-amber-500 to-orange-600',
  },
  sky: {
    iconBg: 'bg-sky-100 dark:bg-sky-950/70',
    iconText: 'text-sky-700 dark:text-sky-300',
    badgeBg: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    ring: 'hover:border-sky-300 dark:hover:border-sky-700',
    softBg: 'bg-sky-50/70 dark:bg-sky-950/30',
    gradient: 'from-sky-600 to-blue-600',
  },
  emerald: {
    iconBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    iconText: 'text-emerald-700 dark:text-emerald-300',
    badgeBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    ring: 'hover:border-emerald-300 dark:hover:border-emerald-700',
    softBg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    gradient: 'from-emerald-600 to-teal-600',
  },
  purple: {
    iconBg: 'bg-purple-100 dark:bg-purple-950/70',
    iconText: 'text-purple-700 dark:text-purple-300',
    badgeBg: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
    ring: 'hover:border-purple-300 dark:hover:border-purple-700',
    softBg: 'bg-purple-50/70 dark:bg-purple-950/30',
    gradient: 'from-purple-600 to-violet-600',
  },
  orange: {
    iconBg: 'bg-orange-100 dark:bg-orange-950/70',
    iconText: 'text-orange-700 dark:text-orange-300',
    badgeBg: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
    ring: 'hover:border-orange-300 dark:hover:border-orange-700',
    softBg: 'bg-orange-50/70 dark:bg-orange-950/30',
    gradient: 'from-orange-600 to-red-600',
  },
};
