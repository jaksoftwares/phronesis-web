'use client';

import { AlertCircle } from 'lucide-react';
import { Label as LabelPrimitive } from 'radix-ui';
import { createContext, useContext, useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface FieldContextValue {
  id: string;
  hintId: string;
  errorId: string;
  invalid: boolean;
  required: boolean;
  hasHint: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/**
 * Wires a control to its label, hint and error (ids, aria-describedby, aria-invalid, aria-required)
 * so every input in the product is labelled the same way. Labels are always visible (brand §10).
 */
export function useFieldControl(props: { id?: string; 'aria-describedby'?: string }) {
  const field = useContext(FieldContext);
  if (!field) return { id: props.id };
  const describedBy = [
    props['aria-describedby'],
    field.hasHint ? field.hintId : null,
    field.invalid ? field.errorId : null,
  ]
    .filter(Boolean)
    .join(' ');
  return {
    id: props.id ?? field.id,
    'aria-describedby': describedBy || undefined,
    'aria-invalid': field.invalid || undefined,
    'aria-required': field.required || undefined,
  };
}

export function Label({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      className={cn('text-body-s text-ink font-semibold', className)}
      {...props}
    />
  );
}

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  /** Shown after the label when the field is optional and the form is mostly required fields. */
  optionalText?: string;
  className?: string;
  id?: string;
  children: ReactNode;
}

export function Field({
  label,
  hint,
  error,
  required = false,
  optionalText,
  className,
  id,
  children,
}: FieldProps) {
  const generated = useId();
  const base = id ?? `field${generated.replace(/:/g, '')}`;
  const value: FieldContextValue = {
    id: base,
    hintId: `${base}-hint`,
    errorId: `${base}-error`,
    invalid: Boolean(error),
    required,
    hasHint: Boolean(hint),
  };

  return (
    <FieldContext.Provider value={value}>
      <div className={cn('flex flex-col gap-1.5', className)}>
        <Label htmlFor={base}>
          {label}
          {required ? (
            <span className="text-crimson" aria-hidden="true">
              {' '}
              *
            </span>
          ) : optionalText ? (
            <span className="text-ink-3 font-normal"> ({optionalText})</span>
          ) : null}
        </Label>
        {hint ? (
          <p id={value.hintId} className="text-body-s text-ink-3">
            {hint}
          </p>
        ) : null}
        {children}
        {error ? (
          <p
            id={value.errorId}
            className="text-body-s text-danger flex items-start gap-1.5 font-semibold"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
