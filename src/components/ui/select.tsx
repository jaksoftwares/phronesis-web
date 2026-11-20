'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useFieldControl } from './field';
import { controlClasses } from './input';

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectProps {
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

/** Single choice from a short list (≤ ~15 options). For long or searchable lists use Combobox. */
export function Select({
  options,
  placeholder = 'Choose…',
  className,
  id,
  'aria-label': ariaLabel,
  ...props
}: SelectProps) {
  const control = useFieldControl({ id });
  return (
    <SelectPrimitive.Root {...props}>
      <SelectPrimitive.Trigger
        {...control}
        aria-label={ariaLabel}
        className={cn(
          controlClasses,
          'data-[placeholder]:text-ink-3 flex h-11 items-center justify-between gap-2 px-3 text-left',
          className
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="text-ink-3 size-5" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="animate-pop-in border-line bg-paper shadow-overlay z-50 max-h-80 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className={cn(
                  'text-body text-ink relative flex min-h-11 cursor-pointer items-center rounded-sm py-2 pr-3 pl-9 outline-none select-none',
                  'data-[highlighted]:bg-crimson-soft data-[disabled]:pointer-events-none data-[disabled]:opacity-50'
                )}
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2.5">
                  <Check className="text-crimson size-4" aria-hidden="true" />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
