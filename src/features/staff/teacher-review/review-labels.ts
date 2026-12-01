import type { Tone } from '@/components/ui/display';
import type { components } from '@/lib/api/schema';

type ApplicationStatus = components['schemas']['ApplicationStatus'];
type ReviewCheck = components['schemas']['ReviewCheck'];

/** Application states as reviewers see them. */
export const REVIEW_STATUS: Record<ApplicationStatus, { label: string; tone: Tone }> = {
  Draft: { label: 'Draft', tone: 'neutral' },
  Submitted: { label: 'Waiting for a reviewer', tone: 'info' },
  UnderReview: { label: 'Under review', tone: 'info' },
  InterviewScheduled: { label: 'Interview scheduled', tone: 'gold' },
  ChangesRequested: { label: 'Changes requested', tone: 'warning' },
  Approved: { label: 'Approved', tone: 'success' },
  Rejected: { label: 'Rejected', tone: 'danger' },
};

export const CHECKS: Record<ReviewCheck, { label: string; hint: string }> = {
  IdentityConfirmed: {
    label: 'Identity confirmed',
    hint: "The ID matches the applicant's name and date of birth.",
  },
  QualificationsConfirmed: {
    label: 'Qualifications confirmed',
    hint: 'The certificates match the qualifications listed.',
  },
  TscConfirmed: {
    label: 'TSC registration confirmed',
    hint: 'The TSC certificate matches the TSC number given.',
  },
  GoodConductConfirmed: {
    label: 'Good conduct confirmed',
    hint: 'A current certificate of good conduct, with nothing of concern.',
  },
  CompetencesFit: {
    label: 'Subjects fit',
    hint: "The grades and subjects chosen fit the applicant's training and experience.",
  },
};

/** The interview time typed in Kenya time (datetime-local), as an instant for the API. */
export function nairobiInstant(local: string): string {
  return `${local}:00+03:00`;
}

/** An instant as a datetime-local value in Kenya time. */
export function toNairobiLocal(iso: string): string {
  return new Date(new Date(iso).getTime() + 3 * 3_600_000).toISOString().slice(0, 16);
}
