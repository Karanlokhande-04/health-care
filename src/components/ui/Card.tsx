import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/helpers';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'outlined' | 'ghost';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hoverable?: boolean;
}

const baseStyles = 'rounded-2xl bg-white dark:bg-wellness-900 transition-all duration-200';

const variants = {
  default: 'border border-wellness-200 dark:border-wellness-800',
  elevated: 'border border-wellness-200 dark:border-wellness-800 shadow-card-elevated',
  outlined: 'border-2 border-wellness-300 dark:border-wellness-700',
  ghost: 'bg-transparent border-none',
};

const paddings = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = 'default', padding = 'md', hoverable = false, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        baseStyles,
        variants[variant],
        paddings[padding],
        hoverable && 'hover:shadow-card-hover hover:-translate-y-0.5 cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
);

Card.displayName = 'Card';

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <div ref={ref} className={cn('mb-4', className)} {...props}>
      {children}
    </div>
  )
);

CardHeader.displayName = 'CardHeader';

export const CardTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, children, ...props }, ref) => (
    <h3
      ref={ref}
      className={cn('text-xl font-semibold text-wellness-900 dark:text-wellness-100', className)}
      {...props}
    >
      {children}
    </h3>
  )
);

CardTitle.displayName = 'CardTitle';

export const CardDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, children, ...props }, ref) => (
    <p
      ref={ref}
      className={cn('mt-1 text-sm text-wellness-500 dark:text-wellness-400', className)}
      {...props}
    >
      {children}
    </p>
  )
);

CardDescription.displayName = 'CardDescription';

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <div ref={ref} className={cn('', className)} {...props}>
      {children}
    </div>
  )
);

CardContent.displayName = 'CardContent';

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('mt-4 pt-4 border-t border-wellness-200 dark:border-wellness-800 flex items-center gap-3', className)}
      {...props}
    >
      {children}
    </div>
  )
);

CardFooter.displayName = 'CardFooter';

export interface StatCardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: 'positive' | 'negative' | 'neutral';
  icon?: ReactNode;
  trend?: Array<{ date: string; value: number }>;
}

export function StatCard({ title, value, change, changeType = 'neutral', icon, trend }: StatCardProps) {
  return (
    <Card variant="elevated" padding="md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-wellness-500 dark:text-wellness-400">{title}</p>
          <p className="mt-1 text-3xl font-bold text-wellness-900 dark:text-wellness-100">{value}</p>
          {change && (
            <p className={cn('mt-1 text-sm flex items-center gap-1',
              changeType === 'positive' && 'text-emerald-600 dark:text-emerald-400',
              changeType === 'negative' && 'text-red-600 dark:text-red-400',
              changeType === 'neutral' && 'text-wellness-500 dark:text-wellness-400'
            )}>
              {changeType === 'positive' && (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
                  <polyline points="17 6 23 6 23 12" />
                </svg>
              )}
              {changeType === 'negative' && (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="1 6 10.5 15.5 15.5 10.5 23 18" />
                  <polyline points="7 6 1 6 1 12" />
                </svg>
              )}
              {change}
            </p>
          )}
        </div>
        {icon && <div className="text-wellness-400 dark:text-wellness-500">{icon}</div>}
      </div>
      {trend && trend.length > 1 && (
        <div className="mt-4 h-16" aria-hidden="true">
          <svg viewBox="0 0 200 50" preserveAspectRatio="none" className="w-full h-full">
            <defs>
              <linearGradient id="trend-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={trend
                .map((point, i) => {
                  const x = (i / (trend.length - 1)) * 200;
                  const y = 50 - (point.value / Math.max(...trend.map((p) => p.value))) * 40;
                  return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                })
                .join(' ')}
              stroke="currentColor"
              strokeWidth="2"
              fill="url(#trend-gradient)"
              className={cn(
                changeType === 'positive' && 'text-emerald-500',
                changeType === 'negative' && 'text-red-500',
                changeType === 'neutral' && 'text-primary-500'
              )}
            />
          </svg>
        </div>
      )}
    </Card>
  );
}