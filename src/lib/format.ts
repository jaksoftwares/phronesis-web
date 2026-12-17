/**
 * Kenyan formatting conventions (brand §8): currency as "KES 2,000", dates as
 * "Mon 24 Nov 2026, 4:00 pm EAT", always in Africa/Nairobi regardless of the device's time zone.
 */

export const LOCALE = 'en-KE';
export const TIME_ZONE = 'Africa/Nairobi';

const kes = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  // Both decimals when there are cents, none for whole shillings.
  trailingZeroDisplay: 'stripIfInteger',
} as Intl.NumberFormatOptions);

/** "KES 2,000" or "KES 1,250.50". Amounts arrive from the API as numbers or decimal strings. */
export function formatKes(amount: number | string): string {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(value)) {
    throw new RangeError(`Not an amount: ${amount}`);
  }
  return `KES ${kes.format(value)}`;
}

const dateParts = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const timeParts = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

function toDate(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Not a date: ${String(value)}`);
  }
  return date;
}

/** "Mon 24 Nov 2026" in Nairobi time. */
export function formatDate(value: Date | string): string {
  const parts = Object.fromEntries(
    dateParts.formatToParts(toDate(value)).map((p) => [p.type, p.value])
  );
  return `${parts.weekday} ${parts.day} ${parts.month} ${parts.year}`;
}

/** "4:00 pm EAT". */
export function formatTime(value: Date | string): string {
  const parts = Object.fromEntries(
    timeParts.formatToParts(toDate(value)).map((p) => [p.type, p.value])
  );
  return `${parts.hour}:${parts.minute} ${String(parts.dayPeriod).toLowerCase()} EAT`;
}

/** "Mon 24 Nov 2026, 4:00 pm EAT". */
export function formatDateTime(value: Date | string): string {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

/** Codes such as M-PESA transaction IDs are shown upper-case, without spaces. */
export function normaliseCode(code: string): string {
  return code.replace(/\s+/g, '').toUpperCase();
}
