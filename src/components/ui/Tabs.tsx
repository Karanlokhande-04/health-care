import { type ReactNode, useRef, useEffect } from 'react';
import { cn } from '@/utils/helpers';

export interface Tab {
  key: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  badge?: string | number;
}

export interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (key: string) => void;
  variant?: 'line' | 'enclosed' | 'soft' | 'pills';
  fullWidth?: boolean;
  className?: string;
}

const variants = {
  line: 'border-b border-wellness-200 dark:border-wellness-700',
  enclosed: 'bg-wellness-100 dark:bg-wellness-800 rounded-xl p-1',
  soft: 'bg-transparent',
  pills: 'bg-transparent',
};

const tabStyles = {
  line: (active: boolean) => cn(
    'px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-all',
    active
      ? 'border-primary-600 text-primary-600 dark:text-primary-400'
      : 'border-transparent text-wellness-500 hover:text-wellness-700 dark:text-wellness-400 dark:hover:text-wellness-200'
  ),
  enclosed: (active: boolean) => cn(
    'px-4 py-2 text-sm font-medium rounded-lg transition-all',
    active
      ? 'bg-white dark:bg-wellness-900 text-primary-600 dark:text-primary-400 shadow-sm'
      : 'text-wellness-500 hover:text-wellness-700 dark:text-wellness-400 dark:hover:text-wellness-200'
  ),
  soft: (active: boolean) => cn(
    'px-4 py-3 text-sm font-medium rounded-lg transition-all',
    active
      ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400'
      : 'text-wellness-500 hover:text-wellness-700 dark:text-wellness-400 dark:hover:text-wellness-200 hover:bg-wellness-100 dark:hover:bg-wellness-800'
  ),
  pills: (active: boolean) => cn(
    'px-4 py-2 text-sm font-medium rounded-lg transition-all',
    active
      ? 'bg-primary-600 text-white shadow-sm'
      : 'text-wellness-500 hover:text-wellness-700 dark:text-wellness-400 dark:hover:text-wellness-200 hover:bg-wellness-100 dark:hover:bg-wellness-800'
  ),
};

export function Tabs({ tabs, activeTab, onChange, variant = 'line', fullWidth = false, className }: TabsProps) {
  const tabsRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (variant === 'line' && tabsRef.current && indicatorRef.current) {
      const activeButton = tabsRef.current.querySelector('[data-active="true"]');
      if (activeButton) {
        const { offsetLeft, offsetWidth } = activeButton as HTMLElement;
        indicatorRef.current.style.transform = `translateX(${offsetLeft}px)`;
        indicatorRef.current.style.width = `${offsetWidth}px`;
      }
    }
  }, [activeTab, variant, tabs]);

  return (
    <div className={cn('w-full', className)}>
      <div
        ref={tabsRef}
        className={cn('flex', fullWidth && 'w-full', variants[variant])}
        role="tablist"
        aria-label="Tabs"
      >
        {tabs.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={tab.key === activeTab}
            aria-controls={`panel-${tab.key}`}
            id={`tab-${tab.key}`}
            disabled={tab.disabled}
            onClick={() => !tab.disabled && onChange(tab.key)}
            className={cn(
              'relative flex items-center justify-center gap-2 whitespace-nowrap',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              tabStyles[variant](tab.key === activeTab),
              fullWidth && 'flex-1'
            )}
            data-active={tab.key === activeTab}
          >
            {tab.icon && <span className="h-4 w-4" aria-hidden="true">{tab.icon}</span>}
            {tab.label}
            {tab.badge && (
              <span className="ml-1.5 px-1.5 py-0.5 text-xs font-medium bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 rounded-full">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
        {variant === 'line' && (
          <div
            ref={indicatorRef}
            className="absolute bottom-0 left-0 h-0.5 bg-primary-600 transition-all duration-200 ease-out pointer-events-none"
            aria-hidden="true"
          />
        )}
      </div>
      <div className="mt-4" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
        {tabs.find((t) => t.key === activeTab)?.label}
      </div>
    </div>
  );
}

export interface TabPanelProps {
  children: ReactNode;
  className?: string;
}

export function TabPanel({ children, className }: TabPanelProps) {
  return <div className={cn('', className)}>{children}</div>;
}

export interface VerticalTabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (key: string) => void;
  className?: string;
}

export function VerticalTabs({ tabs, activeTab, onChange, className }: VerticalTabsProps) {
  return (
    <div className={cn('flex gap-6', className)}>
      <nav className="flex-1 max-w-xs" aria-label="Vertical tabs">
        <ul role="tablist" className="space-y-1 bg-wellness-50 dark:bg-wellness-800/50 rounded-xl p-1">
          {tabs.map((tab) => (
            <li key={tab.key} role="presentation">
              <button
                role="tab"
                aria-selected={tab.key === activeTab}
                aria-controls={`vpanel-${tab.key}`}
                id={`vtab-${tab.key}`}
                disabled={tab.disabled}
                onClick={() => !tab.disabled && onChange(tab.key)}
                className={cn(
                  'w-full px-4 py-3 text-sm font-medium rounded-lg transition-all text-left',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
                  tab.key === activeTab
                    ? 'bg-white dark:bg-wellness-900 text-primary-600 dark:text-primary-400 shadow-sm'
                    : 'text-wellness-500 hover:text-wellness-700 dark:text-wellness-400 dark:hover:text-wellness-200 hover:bg-white dark:hover:bg-wellness-800'
                )}
              >
                <div className="flex items-center gap-3">
                  {tab.icon && <span className="h-5 w-5 flex-shrink-0" aria-hidden="true">{tab.icon}</span>}
                  <span className="flex-1">{tab.label}</span>
                  {tab.badge && (
                    <span className={cn(
                      'px-2 py-0.5 text-xs font-medium rounded-full',
                      tab.key === activeTab
                        ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400'
                        : 'bg-wellness-200 dark:bg-wellness-700 text-wellness-600 dark:text-wellness-400'
                    )}>
                      {tab.badge}
                    </span>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex-1 min-w-0" role="tabpanel" id={`vpanel-${activeTab}`} aria-labelledby={`vtab-${activeTab}`}>
        {tabs.find((t) => t.key === activeTab)?.label}
      </div>
    </div>
  );
}