import { type ReactNode } from 'react';
import { cn } from '@/utils/helpers';

export interface BadgeProps {
  children: ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
  className?: string;
}

const variants = {
  default: 'bg-wellness-100 text-wellness-700 dark:bg-wellness-800 dark:text-wellness-300',
  success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  error: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  info: 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400',
  outline: 'bg-transparent border border-wellness-300 dark:border-wellness-600 text-wellness-700 dark:text-wellness-300',
};

const sizes = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
  lg: 'px-3 py-1 text-sm',
};

const dotColors = {
  default: 'bg-wellness-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-red-500',
  info: 'bg-primary-500',
  outline: 'bg-wellness-500',
};

export function Badge({ children, variant = 'default', size = 'md', dot = false, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium rounded-full',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dotColors[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
}

export interface StatusBadgeProps {
  status: string;
  mapping?: Record<string, BadgeProps['variant']>;
  showDot?: boolean;
}

const defaultMapping: Record<string, BadgeProps['variant']> = {
  scheduled: 'info',
  confirmed: 'info',
  'in-progress': 'warning',
  completed: 'success',
  cancelled: 'error',
  'no-show': 'error',
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  draft: 'default',
  active: 'success',
  inactive: 'default',
  paid: 'success',
  unpaid: 'warning',
  overdue: 'error',
  refunded: 'info',
};

export function StatusBadge({ status, mapping = defaultMapping, showDot = true }: StatusBadgeProps) {
  const variant = mapping[status] || 'default';
  const label = status.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  return <Badge variant={variant} dot={showDot}>{label}</Badge>;
}