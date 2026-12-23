import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/utils/helpers';
import { Button } from './Button';

export interface DropdownItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  dangerous?: boolean;
  shortcut?: string;
  dividerAfter?: boolean;
}

export interface DropdownProps {
  trigger: ReactNode;
  items: DropdownItem[];
  onSelect: (key: string) => void;
  align?: 'left' | 'right';
  className?: string;
  triggerClassName?: string;
}

export function Dropdown({ trigger, items, onSelect, align = 'right', className, triggerClassName }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
          setIsOpen(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleItemClick = (key: string, disabled?: boolean) => {
    if (disabled) return;
    onSelect(key);
    setIsOpen(false);
  };

  const dropdownContent = (
    <div
      ref={dropdownRef}
      className={cn(
        'fixed z-50 mt-1.5 min-w-[180px] bg-white dark:bg-wellness-900 rounded-xl border border-wellness-200 dark:border-wellness-700 shadow-lg py-1 animate-fade-in',
        align === 'right' ? 'right-0' : 'left-0',
        className
      )}
      role="menu"
      aria-orientation="vertical"
    >
      {items.map((item, index) => (
        <Fragment key={item.key}>
          <button
            onClick={() => handleItemClick(item.key, item.disabled)}
            disabled={item.disabled}
            role="menuitem"
            tabIndex={-1}
            className={cn(
              'w-full px-4 py-2 text-sm flex items-center gap-3 transition-colors',
              'hover:bg-wellness-100 dark:hover:bg-wellness-800',
              'focus:outline-none focus:bg-wellness-100 dark:focus:bg-wellness-800',
              item.dangerous && 'text-red-600 dark:text-red-400',
              item.disabled && 'opacity-50 cursor-not-allowed text-wellness-400 dark:text-wellness-500'
            )}
          >
            {item.icon && <span className="h-4 w-4 flex-shrink-0" aria-hidden="true">{item.icon}</span>}
            <span className="flex-1">{item.label}</span>
            {item.shortcut && <span className="text-xs text-wellness-400 dark:text-wellness-500 font-mono">{item.shortcut}</span>}
          </button>
          {item.dividerAfter && index < items.length - 1 && (
            <div className="h-px bg-wellness-200 dark:bg-wellness-700 my-1" role="separator" />
          )}
        </Fragment>
      ))}
    </div>
  );

  return (
    <div className="relative inline-block" onClick={() => setIsOpen(!isOpen)}>
      <Button
        ref={triggerRef}
        variant="ghost"
        className={cn('gap-1.5', triggerClassName)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="Open menu"
      >
        {trigger}
        <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
      </Button>
      {isOpen && createPortal(dropdownContent, document.body)}
    </div>
  );
}

export interface SelectDropdownProps {
  value: string;
  placeholder?: string;
  options: Array<{ value: string; label: string; icon?: ReactNode; disabled?: boolean }>;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
}

export function SelectDropdown({ value, placeholder, options, onChange, className, disabled, error }: SelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
          setIsOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find((o) => o.value === value);

  return (
    <div className={cn('relative w-full', className)}>
      <Button
        ref={triggerRef}
        variant="outline"
        className={cn('w-full justify-between', error && 'border-red-500')}
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-labelledby={placeholder ? undefined : 'select-label'}
      >
        <span className={cn('truncate flex-1', !selectedOption && !value && 'text-wellness-400 dark:text-wellness-500')}>
          {selectedOption?.label || value || placeholder || 'Select...'}
        </span>
        <ChevronDown className={cn('h-4 w-4 flex-shrink-0 ml-2 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
      </Button>
      {isOpen && !disabled && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-50 mt-1.5 w-full bg-white dark:bg-wellness-900 rounded-xl border border-wellness-200 dark:border-wellness-700 shadow-lg py-1 animate-fade-in max-h-60 overflow-auto"
          role="listbox"
          aria-label={placeholder}
        >
          {options.map((option) => (
            <button
              key={option.value}
              onClick={() => { onChange(option.value); setIsOpen(false); }}
              disabled={option.disabled}
              role="option"
              aria-selected={option.value === value}
              className={cn(
                'w-full px-4 py-2 text-sm flex items-center gap-3 transition-colors',
                'hover:bg-wellness-100 dark:hover:bg-wellness-800',
                'focus:outline-none focus:bg-wellness-100 dark:focus:bg-wellness-800',
                option.value === value && 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400',
                option.disabled && 'opacity-50 cursor-not-allowed'
              )}
            >
              {option.icon && <span className="h-4 w-4 flex-shrink-0" aria-hidden="true">{option.icon}</span>}
              <span>{option.label}</span>
              {option.value === value && <Check className="h-4 w-4 ml-auto text-primary-600" aria-hidden="true" />}
            </button>
          ))}
        </div>,
        document.body
      )}
      {error && <p className="mt-1.5 text-sm text-red-500" role="alert">{error}</p>}
    </div>
  );
}