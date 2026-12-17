'use client';

import { CalendarDays } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { DayPicker, type Matcher } from 'react-day-picker';
import { formatDate, TIME_ZONE } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useFieldControl } from './field';
import { controlClasses } from './input';

export interface DatePickerProps {
  value: Date | null;
  onValueChange: (value: Date | null) => void;
  placeholder?: string;
  /** Dates that cannot be chosen, e.g. `{ before: today }` for future-only bookings. */
  disabled?: Matcher | Matcher[];
  id?: string;
  className?: string;
}

/** Calendar date in East Africa Time (Africa/Nairobi), whatever the device's time zone. */
export function DatePicker({
  value,
  onValueChange,
  placeholder = 'Choose a date',
  disabled,
  id,
  className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const control = useFieldControl({ id });

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          {...control}
          aria-haspopup="dialog"
          className={cn(
            controlClasses,
            'flex h-11 items-center justify-between gap-2 px-3 text-left',
            !value && 'text-ink-3',
            className
          )}
        >
          <span>{value ? formatDate(value) : placeholder}</span>
          <CalendarDays className="text-ink-3 size-5" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          aria-label="Choose a date"
          className="animate-pop-in border-line bg-paper shadow-overlay z-50 rounded-md border p-3"
        >
          <DayPicker
            mode="single"
            timeZone={TIME_ZONE}
            weekStartsOn={1}
            selected={value ?? undefined}
            defaultMonth={value ?? undefined}
            disabled={disabled}
            onSelect={(date) => {
              onValueChange(date ?? null);
              setOpen(false);
            }}
            classNames={{
              root: 'text-body-s text-ink',
              months: 'flex flex-col gap-4',
              month: 'flex flex-col gap-3',
              month_caption: 'flex h-9 items-center px-1 font-heading text-h3 text-ink',
              caption_label: 'font-semibold',
              nav: 'absolute top-3 right-3 flex gap-1',
              button_previous:
                'inline-flex size-9 items-center justify-center rounded-md text-ink-2 hover:bg-parchment-2',
              button_next:
                'inline-flex size-9 items-center justify-center rounded-md text-ink-2 hover:bg-parchment-2',
              chevron: 'size-4 fill-current',
              month_grid: 'border-collapse',
              weekdays: 'flex',
              weekday: 'w-10 text-caption font-semibold text-ink-3',
              week: 'flex',
              day: 'size-10 p-0 text-center',
              day_button: 'size-10 rounded-md hover:bg-crimson-soft',
              today: 'font-bold text-crimson',
              selected:
                '[&>button]:bg-crimson [&>button]:text-on-crimson [&>button]:hover:bg-crimson-deep',
              outside: 'text-ink-3 opacity-60',
              disabled: 'opacity-40 [&>button]:cursor-not-allowed [&>button]:hover:bg-transparent',
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
