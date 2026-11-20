'use client';

import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';
import { useFieldControl } from './field';

export const controlClasses = cn(
  'w-full rounded-sm border border-line-strong bg-paper text-body text-ink placeholder:text-ink-3',
  'transition-colors duration-[var(--duration-fast)]',
  'hover:border-ink-3 focus-visible:border-crimson',
  'disabled:cursor-not-allowed disabled:bg-parchment-2 disabled:text-ink-3',
  'aria-invalid:border-danger aria-invalid:hover:border-danger'
);

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Fixed text before the value, e.g. "KES" or "+254". */
  leading?: ReactNode;
  trailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, leading, trailing, type = 'text', ...props },
  ref
) {
  const control = useFieldControl(props);
  const input = (
    <input
      ref={ref}
      type={type}
      className={cn(
        controlClasses,
        'h-11 px-3',
        leading ? 'pl-14' : null,
        trailing ? 'pr-14' : null,
        className
      )}
      {...props}
      {...control}
    />
  );
  if (!leading && !trailing) return input;
  return (
    <div className="relative">
      {leading ? (
        <span className="border-line text-body-s text-ink-2 pointer-events-none absolute inset-y-0 left-0 flex w-12 items-center justify-center border-r font-semibold">
          {leading}
        </span>
      ) : null}
      {input}
      {trailing ? (
        <span className="text-body-s text-ink-3 pointer-events-none absolute inset-y-0 right-0 flex w-12 items-center justify-center">
          {trailing}
        </span>
      ) : null}
    </div>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, rows = 4, ...props }, ref) {
  const control = useFieldControl(props);
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(controlClasses, 'min-h-24 px-3 py-2.5', className)}
      {...props}
      {...control}
    />
  );
});
