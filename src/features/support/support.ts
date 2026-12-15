import type { Tone } from '@/components/ui/display';
import type { components } from '@/lib/api/schema';

export type TicketCategory = components['schemas']['TicketCategory'];
export type TicketPriority = components['schemas']['TicketPriority'];
export type TicketStatus = components['schemas']['TicketStatus'];
export type TicketMessage = components['schemas']['TicketMessageView'];
export type TicketAttachment = components['schemas']['TicketAttachmentView'];
export type MyTicket = components['schemas']['MyTicketView'];
export type Ticket = components['schemas']['TicketView'];

export const CATEGORIES: Record<TicketCategory, string> = {
  Account: 'My account or signing in',
  Payments: 'Payments and subscriptions',
  Classes: 'Live classes',
  Learning: 'Lessons and assessments',
  Store: 'Exam papers and marking schemes',
  Teaching: 'Teaching on Phronesis',
  Technical: 'Something isn’t working',
  Other: 'Something else',
};

export const PRIORITIES: Record<TicketPriority, { label: string; tone: Tone }> = {
  Low: { label: 'Low', tone: 'neutral' },
  Normal: { label: 'Normal', tone: 'info' },
  High: { label: 'High', tone: 'warning' },
  Urgent: { label: 'Urgent', tone: 'danger' },
};

/** Statuses as the person who asked reads them. */
export const MY_STATUS: Record<TicketStatus, { label: string; tone: Tone }> = {
  New: { label: 'Received', tone: 'info' },
  Open: { label: 'We’re on it', tone: 'info' },
  WaitingOnRequester: { label: 'Waiting for you', tone: 'warning' },
  Resolved: { label: 'Resolved', tone: 'success' },
  Closed: { label: 'Closed', tone: 'neutral' },
};

/** Statuses as the help desk reads them. */
export const DESK_STATUS: Record<TicketStatus, { label: string; tone: Tone }> = {
  New: { label: 'New', tone: 'warning' },
  Open: { label: 'Open', tone: 'info' },
  WaitingOnRequester: { label: 'Waiting on requester', tone: 'neutral' },
  Resolved: { label: 'Resolved', tone: 'success' },
  Closed: { label: 'Closed', tone: 'neutral' },
};

/** The server's limits: files per message, their size and types. */
export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const FILE_TYPES = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'] as const;

/** A page in this app to mention on a request, or null when the value isn't one. */
export function pageFrom(value: string | undefined): string | null {
  return value && value.startsWith('/') && !value.startsWith('//') && value.length <= 300
    ? value
    : null;
}

const BY_PAGE: readonly (readonly [prefix: string, category: TicketCategory])[] = [
  ['/account/orders', 'Payments'],
  ['/account/subscriptions', 'Payments'],
  ['/plans', 'Payments'],
  ['/account/cart', 'Store'],
  ['/account/purchases', 'Store'],
  ['/account/marking-schemes', 'Store'],
  ['/account', 'Account'],
  ['/learn/classes', 'Classes'],
  ['/family/classes', 'Classes'],
  ['/teach/classes', 'Classes'],
  ['/learn', 'Learning'],
  ['/teach', 'Teaching'],
];

/** What a request made from a page is most likely about; the person can change it. */
export function likelyCategory(page: string | null): TicketCategory | '' {
  if (!page) return '';
  return BY_PAGE.find(([prefix]) => page === prefix || page.startsWith(`${prefix}/`))?.[1] ?? '';
}
