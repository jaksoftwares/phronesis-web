import type { Tone } from '@/components/ui/display';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';

type Schemas = components['schemas'];
export type ConcernSubject = Schemas['ConcernSubject'];
export type ConcernSeverity = Schemas['ConcernSeverity'];
export type ConcernStatus = Schemas['ConcernStatus'];
export type ConcernOutcome = NonNullable<Schemas['ConcernOutcome']>;
export type ConcernRecordKind = Schemas['ConcernRecordKind'];
export type Concern = Schemas['ConcernView'];
export type ConcernSummary = Schemas['ConcernSummary'];
export type Restriction = Schemas['RestrictionView'];
export type RestrictionKind = Schemas['RestrictionKind'];
export type Takedown = Schemas['TakedownView'];

export const SUBJECTS: Record<ConcernSubject, string> = {
  Person: 'A person',
  Resource: 'A resource',
  ClassQuestion: 'A class question',
  ClassAnswer: 'A class answer',
  Class: 'A class',
  Other: 'Something else',
};

export const SEVERITIES: Record<ConcernSeverity, { label: string; tone: Tone }> = {
  Normal: { label: 'Normal', tone: 'neutral' },
  High: { label: 'High', tone: 'warning' },
  Urgent: { label: 'Urgent', tone: 'danger' },
};

export const CONCERN_STATUS: Record<ConcernStatus, { label: string; tone: Tone }> = {
  New: { label: 'New', tone: 'warning' },
  InProgress: { label: 'In progress', tone: 'info' },
  Closed: { label: 'Closed', tone: 'neutral' },
};

export const OUTCOMES: Record<ConcernOutcome, { label: string; description: string }> = {
  ActionTaken: { label: 'Action taken', description: 'Founded, and dealt with.' },
  NoActionNeeded: { label: 'No action needed', description: 'Looked into; nothing more to do.' },
  Referred: {
    label: 'Referred',
    description: 'Passed to the police, children’s services or another authority.',
  },
};

export const RECORD_KINDS: Record<ConcernRecordKind, string> = {
  Note: 'Note',
  Assigned: 'Assigned',
  Severity: 'Severity',
  Escalated: 'Escalated',
  Action: 'Action',
  Closed: 'Closed',
  Reopened: 'Reopened',
};

/** `can't` finishes the sentence "You can't … for now"; `label` is what staff choose. */
export const RESTRICTIONS: Record<RestrictionKind, { label: string; cannot: string }> = {
  Booking: { label: 'Booking classes', cannot: 'book live classes' },
  Teaching: { label: 'Teaching classes', cannot: 'teach live classes' },
  Questions: {
    label: 'Class questions and answers',
    cannot: 'ask or answer questions in classes',
  },
  Publishing: {
    label: 'Writing and publishing resources',
    cannot: 'write or change lessons, papers and questions',
  },
};

export const until = (endsAt: string | null) =>
  endsAt ? `Until ${formatDateTime(endsAt)}` : 'Until staff lift it';
