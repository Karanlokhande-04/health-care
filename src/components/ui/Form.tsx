import { type ReactNode, useState, useCallback } from 'react';
import { cn } from '@/utils/helpers';
import { Input, Textarea, Select, SelectOption } from './Input';
import { Button } from './Button';

export interface FieldConfig {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'date' | 'time' | 'datetime-local' | 'textarea' | 'select';
  placeholder?: string;
  required?: boolean;
  hint?: string;
  options?: SelectOption[];
  validation?: (value: string) => string | undefined;
  disabled?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  className?: string;
}

export interface FormFieldProps {
  config: FieldConfig;
  value: string;
  error?: string;
  onChange: (name: string, value: string) => void;
  onBlur?: (name: string) => void;
}

export function FormField({ config, value, error, onChange, onBlur }: FormFieldProps) {
  const { type = 'text', ...rest } = config;
  const fieldError = error || (config.validation ? config.validation(value) : undefined);

  if (type === 'textarea') {
    return (
      <Textarea
        {...rest}
        value={value}
        onChange={(e) => onChange(config.name, e.target.value)}
        onBlur={() => onBlur?.(config.name)}
        error={fieldError}
      />
    );
  }

  if (type === 'select') {
    return (
      <Select
        {...rest}
        options={config.options || []}
        value={value}
        onChange={(v: string) => onChange(config.name, v)}
        onBlur={() => onBlur?.(config.name)}
        error={fieldError}
      />
    );
  }

  return (
    <Input
      {...rest}
      type={type}
      value={value}
      onChange={(e) => onChange(config.name, e.target.value)}
      onBlur={() => onBlur?.(config.name)}
      error={fieldError}
    />
  );
}

export interface FormSectionProps {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function FormSection({ title, description, children, className }: FormSectionProps) {
  return (
    <fieldset className={cn('space-y-4', className)}>
      {(title || description) && (
        <div className="mb-4">
          {title && <legend className="text-lg font-medium text-wellness-900 dark:text-wellness-100">{title}</legend>}
          {description && <p className="mt-1 text-sm text-wellness-500 dark:text-wellness-400">{description}</p>}
        </div>
      )}
      {children}
    </fieldset>
  );
}

export interface FormProps<T extends Record<string, string>> {
  initialValues: T;
  fields: FieldConfig[];
  onSubmit: (values: T) => Promise<void> | void;
  submitText?: string;
  cancelText?: string;
  onCancel?: () => void;
  loading?: boolean;
  className?: string;
  layout?: 'vertical' | 'horizontal';
}

export function Form<T extends Record<string, string>>({
  initialValues,
  fields,
  onSubmit,
  submitText = 'Submit',
  cancelText = 'Cancel',
  onCancel,
  loading = false,
  className,
  layout = 'vertical',
}: FormProps<T>) {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = useCallback((name: string, value: string) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }, [errors]);

  const handleBlur = useCallback((name: string) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    const field = fields.find((f) => f.name === name);
    if (field?.validation) {
      const error = field.validation(values[name]);
      if (error) {
        setErrors((prev) => ({ ...prev, [name]: error }));
      }
    }
  }, [fields, values]);

  const validateAll = useCallback((): boolean => {
    let isValid = true;
    const newErrors: Record<string, string> = {};

    fields.forEach((field) => {
      if (field.validation) {
        const error = field.validation(values[field.name]);
        if (error) {
          newErrors[field.name] = error;
          isValid = false;
        }
      }
      if (field.required && !values[field.name]) {
        newErrors[field.name] = `${field.label} is required`;
        isValid = false;
      }
    });

    setErrors(newErrors);
    const allTouched = fields.reduce((acc, f) => ({ ...acc, [f.name]: true }), {} as Record<string, boolean>);
    setTouched(allTouched);
    return isValid;
  }, [fields, values]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAll()) return;
    setIsSubmitting(true);
    try {
      await onSubmit(values);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cn('space-y-6', className)} noValidate>
      <div className={cn('space-y-4', layout === 'horizontal' && 'md:grid md:grid-cols-2 md:gap-6')}>
        {fields.map((field) => (
          <FormField
            key={field.name}
            config={field}
            value={values[field.name] || ''}
            error={touched[field.name] ? errors[field.name] : undefined}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        ))}
      </div>
      <div className="flex justify-end gap-3 pt-4 border-t border-wellness-200 dark:border-wellness-700">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting || loading}>
            {cancelText}
          </Button>
        )}
        <Button type="submit" loading={isSubmitting || loading} disabled={loading}>
          {submitText}
        </Button>
      </div>
    </form>
  );
}