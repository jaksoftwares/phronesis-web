'use client';

import { Check, Minus } from 'lucide-react';
import {
  Checkbox as CheckboxPrimitive,
  RadioGroup as RadioPrimitive,
  Switch as SwitchPrimitive,
} from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Checkbox with its label; the whole row is the click target (≥ 44 px tall). */
export function Checkbox({
  label,
  description,
  className,
  id,
  ...props
}: ComponentProps<typeof CheckboxPrimitive.Root> & { label: ReactNode; description?: ReactNode }) {
  const generated = useId();
  const controlId = id ?? generated;
  return (
    <div className={cn('flex min-h-11 items-start gap-3 py-2', className)}>
      <CheckboxPrimitive.Root
        id={controlId}
        aria-describedby={description ? `${controlId}-desc` : undefined}
        className={cn(
          'border-line-strong bg-paper mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border',
          'data-[state=checked]:border-crimson data-[state=checked]:bg-crimson data-[state=checked]:text-on-crimson',
          'data-[state=indeterminate]:border-crimson data-[state=indeterminate]:bg-crimson data-[state=indeterminate]:text-on-crimson',
          'aria-invalid:border-danger disabled:opacity-50'
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator>
          {props.checked === 'indeterminate' ? (
            <Minus className="size-4" />
          ) : (
            <Check className="size-4" strokeWidth={3} />
          )}
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <div className="flex flex-col">
        <label htmlFor={controlId} className="text-body text-ink cursor-pointer">
          {label}
        </label>
        {description ? (
          <span id={`${controlId}-desc`} className="text-body-s text-ink-3">
            {description}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

/** Radio group. Give it an accessible name with aria-label or aria-labelledby (e.g. a Field label). */
export function RadioGroup({
  options,
  className,
  ...props
}: ComponentProps<typeof RadioPrimitive.Root> & { options: readonly RadioOption[] }) {
  const base = useId();
  return (
    <RadioPrimitive.Root className={cn('flex flex-col', className)} {...props}>
      {options.map((option) => {
        const id = `${base}-${option.value}`;
        return (
          <div key={option.value} className="flex min-h-11 items-start gap-3 py-2">
            <RadioPrimitive.Item
              id={id}
              value={option.value}
              disabled={option.disabled}
              aria-describedby={option.description ? `${id}-desc` : undefined}
              className={cn(
                'border-line-strong bg-paper mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border',
                'data-[state=checked]:border-crimson disabled:opacity-50'
              )}
            >
              <RadioPrimitive.Indicator className="bg-crimson size-2.5 rounded-full" />
            </RadioPrimitive.Item>
            <div className="flex flex-col">
              <label htmlFor={id} className="text-body text-ink cursor-pointer">
                {option.label}
              </label>
              {option.description ? (
                <span id={`${id}-desc`} className="text-body-s text-ink-3">
                  {option.description}
                </span>
              ) : null}
            </div>
          </div>
        );
      })}
    </RadioPrimitive.Root>
  );
}

export function Switch({
  label,
  description,
  className,
  id,
  ...props
}: ComponentProps<typeof SwitchPrimitive.Root> & { label: ReactNode; description?: ReactNode }) {
  const generated = useId();
  const controlId = id ?? generated;
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4 py-2', className)}>
      <div className="flex flex-col">
        <label htmlFor={controlId} className="text-body text-ink cursor-pointer">
          {label}
        </label>
        {description ? (
          <span id={`${controlId}-desc`} className="text-body-s text-ink-3">
            {description}
          </span>
        ) : null}
      </div>
      <SwitchPrimitive.Root
        id={controlId}
        aria-describedby={description ? `${controlId}-desc` : undefined}
        className={cn(
          'border-line-strong bg-parchment-2 relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors',
          'data-[state=checked]:border-crimson data-[state=checked]:bg-crimson disabled:opacity-50'
        )}
        {...props}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            'bg-paper shadow-overlay block size-5 translate-x-0.5 rounded-full transition-transform duration-[var(--duration-fast)]',
            'data-[state=checked]:translate-x-[1.375rem]'
          )}
        />
      </SwitchPrimitive.Root>
    </div>
  );
}
