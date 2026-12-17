'use client';

import { Command } from 'cmdk';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { useFieldControl } from './field';
import { controlClasses } from './input';

export interface ComboboxOption {
  value: string;
  label: string;
  /** Extra text matched by search but not shown, e.g. a county for a school. */
  keywords?: string[];
}

export interface ComboboxProps {
  options: readonly ComboboxOption[];
  value: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/** Searchable single choice for long lists (schools, subjects, strands, counties). */
export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = 'Choose…',
  searchPlaceholder = 'Search…',
  emptyText = 'No matches.',
  disabled,
  id,
  className,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const control = useFieldControl({ id });
  const selected = options.find((o) => o.value === value);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild disabled={disabled}>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          {...control}
          className={cn(
            controlClasses,
            'flex h-11 items-center justify-between gap-2 px-3 text-left',
            !selected && 'text-ink-3',
            className
          )}
        >
          <span className="truncate">{selected?.label ?? placeholder}</span>
          <ChevronsUpDown className="text-ink-3 size-5 shrink-0" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          id={listId}
          align="start"
          sideOffset={4}
          className="animate-pop-in border-line bg-paper shadow-overlay z-50 w-[var(--radix-popover-trigger-width)] min-w-64 rounded-md border"
        >
          <Command loop>
            <Command.Input
              placeholder={searchPlaceholder}
              className="border-line text-body text-ink placeholder:text-ink-3 h-11 w-full border-b bg-transparent px-3 outline-none"
            />
            <Command.List className="max-h-72 overflow-y-auto p-1">
              <Command.Empty className="text-body-s text-ink-3 px-3 py-6 text-center">
                {emptyText}
              </Command.Empty>
              {options.map((option) => (
                <Command.Item
                  key={option.value}
                  value={option.value}
                  keywords={[option.label, ...(option.keywords ?? [])]}
                  onSelect={() => {
                    onValueChange(option.value === value ? null : option.value);
                    setOpen(false);
                  }}
                  className="text-body text-ink data-[selected=true]:bg-crimson-soft flex min-h-11 cursor-pointer items-center gap-2 rounded-sm px-3 py-2"
                >
                  <Check
                    className={cn(
                      'text-crimson size-4',
                      option.value === value ? 'opacity-100' : 'opacity-0'
                    )}
                    aria-hidden="true"
                  />
                  {option.label}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
