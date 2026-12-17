import { useEffect, useState } from 'react';
import type { Tone } from '@/components/ui/display';
import type { components } from '@/lib/api/schema';

export type ClassKind = components['schemas']['ClassKind'];
export type ClassBooking = components['schemas']['ClassBookingView'];
export type BookingStatus = components['schemas']['BookingStatus'];
export type AttendanceMark = NonNullable<components['schemas']['Attendance']>;
export type ClassOffering = components['schemas']['ClassOfferingView'];
export type ClassOfferingSummary = components['schemas']['ClassOfferingSummary'];
export type ClassOfferingStatus = components['schemas']['ClassOfferingStatus'];
export type TaughtSession = components['schemas']['TaughtSessionView'];
export type TaughtSessionDetail = components['schemas']['TaughtSessionDetail'];
export type ClassIncident = components['schemas']['ClassIncidentView'];
export type TimeWindow = components['schemas']['TimeWindow'];
export type DayOfWeek = components['schemas']['DayOfWeek'];
export type EarningStatus = components['schemas']['EarningStatus'];

export const CLASS_KINDS: Record<ClassKind, string> = {
  OneToOne: 'One-to-one',
  Group: 'Group',
};

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: Tone }> = {
  Requested: { label: 'Waiting for the teacher', tone: 'warning' },
  Confirmed: { label: 'Confirmed: link to come', tone: 'info' },
  Scheduled: { label: 'Scheduled', tone: 'success' },
  Completed: { label: 'Completed', tone: 'neutral' },
  Cancelled: { label: 'Cancelled', tone: 'neutral' },
  NoShow: { label: 'Missed', tone: 'danger' },
  Excused: { label: 'Excused', tone: 'neutral' },
};

export const ATTENDANCE: Record<AttendanceMark, string> = {
  Present: 'Present',
  Late: 'Late',
  Absent: 'Absent',
  Excused: 'Excused',
};

export const OFFERING_STATUS: Record<ClassOfferingStatus, { label: string; tone: Tone }> = {
  Draft: { label: 'Draft', tone: 'neutral' },
  Published: { label: 'Published', tone: 'success' },
  Archived: { label: 'Archived', tone: 'neutral' },
};

export const EARNING_STATUS: Record<EarningStatus, { label: string; tone: Tone }> = {
  Pending: { label: 'Waiting for rates', tone: 'warning' },
  Earned: { label: 'Owed', tone: 'info' },
  Paid: { label: 'Paid', tone: 'success' },
  Void: { label: 'Void', tone: 'neutral' },
};

/** Bookings still going ahead: they hold a seat and can be cancelled or moved. */
export const ACTIVE: readonly BookingStatus[] = ['Requested', 'Confirmed', 'Scheduled'];

/** Monday first, as the week reads in Kenya. */
export const WEEK: readonly DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const EAT_MS = 3 * 60 * 60 * 1000;

/** The time now in milliseconds, kept fresh each minute so windows such as "join from 15 minutes before" open on screen. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** "2026-12-15" for the Nairobi calendar day an instant falls on. */
export function nairobiDay(value: string | Date): string {
  const ms = typeof value === 'string' ? Date.parse(value) : value.getTime();
  return new Date(ms + EAT_MS).toISOString().slice(0, 10);
}

/** A datetime-local value ("2026-12-15T16:00") showing Nairobi time, whatever the device's time zone. */
export function toNairobiInput(value: string | null | undefined): string {
  if (!value) return '';
  return new Date(Date.parse(value) + EAT_MS).toISOString().slice(0, 16);
}

/** A datetime-local value read as Nairobi time, as an API instant; null when empty or malformed. */
export function fromNairobiInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}:00+03:00`);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** "16:00" from the API's "16:00:00". */
export function shortTime(value: string): string {
  return value.slice(0, 5);
}

/** "09:00–12:30"; a window ending at midnight reads "24:00". */
export function windowText(w: TimeWindow): string {
  const end = shortTime(w.end);
  return `${shortTime(w.start)}–${end === '00:00' ? '24:00' : end}`;
}

/** An "HH:mm" input as the API's time of day; "24:00" (end of day) is midnight. */
export function apiTime(value: string): string {
  return value === '24:00' ? '00:00:00' : `${value}:00`;
}

/** Whole and fractional minutes as "1 h 30 min". */
export function durationText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h > 0 ? `${h} h` : null, m > 0 ? `${m} min` : null].filter(Boolean).join(' ') || '0 min';
}

/** Groups instants by Nairobi day, keeping their order. */
export function byDay<T>(items: readonly T[], at: (item: T) => string): [string, T[]][] {
  const days = new Map<string, T[]>();
  for (const item of items) {
    const day = nairobiDay(at(item));
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return [...days.entries()];
}
