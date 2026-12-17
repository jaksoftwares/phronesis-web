import type { Tone } from '@/components/ui/display';
import type { components, paths } from '@/lib/api/schema';

export type Resource = components['schemas']['ResourceDetail'];
export type ResourceSummary = components['schemas']['ResourceSummary'];
export type ResourceType = components['schemas']['ResourceType'];
export type ResourceStatus = components['schemas']['ResourceStatus'];
export type VersionStatus = components['schemas']['VersionStatus'];
export type AccessLevel = components['schemas']['AccessLevel'];
export type LicenceType = components['schemas']['LicenceType'];
export type ExamKind = components['schemas']['ExamKind'];
export type VideoState = components['schemas']['VideoState'];
export type FileLink = components['schemas']['FileLink'];

/**
 * Who is working in the studio. Staff (content.manage) use /admin/resources and see every resource and the
 * publishing settings; teachers (content.contribute) use /me/resources for their own drafts only. Both
 * routes take the same requests and give the same answers.
 */
export type StudioMode = 'staff' | 'teacher';

type AdminResourcePath = Extract<keyof paths, `/api/v1/admin/resources${string}`>;

/** The route for this mode, keeping the staff route's types (the teacher route is identical in shape). */
export function studioPath<P extends AdminResourcePath>(mode: StudioMode, path: P): P {
  return (
    mode === 'staff' ? path : path.replace('/api/v1/admin/resources', '/api/v1/me/resources')
  ) as P;
}

/** Where a resource opens in the studio. */
export function studioHref(mode: StudioMode, id?: string): string {
  const base = mode === 'staff' ? '/staff/content' : '/teach/resources';
  return id ? `${base}/${id}` : base;
}

export const RESOURCE_TYPES: Record<ResourceType, { label: string; hint: string }> = {
  Notes: { label: 'Notes', hint: 'Topic notes learners read.' },
  PastPaper: { label: 'Past paper', hint: 'An exam paper from an earlier sitting.' },
  TopicalQuestions: { label: 'Topical questions', hint: 'Questions on one topic.' },
  Exercise: { label: 'Worksheet', hint: 'Exercises learners can download and work on.' },
  Exam: { label: 'Exam', hint: 'A full exam paper, e.g. a Phronesis original.' },
  MarkingScheme: { label: 'Marking scheme', hint: 'Answers to a paper. Always staff only.' },
  Video: { label: 'Video', hint: 'A lesson video.' },
  Animation: { label: 'Animation', hint: 'A short animated explanation.' },
  ClassMaterial: { label: 'Class material', hint: 'Material used in a live class.' },
  TeacherResource: { label: 'Teacher resource', hint: 'Guidance for teachers.' },
};

export const RESOURCE_TYPE_OPTIONS = (Object.keys(RESOURCE_TYPES) as ResourceType[]).map(
  (value) => ({
    value,
    label: RESOURCE_TYPES[value].label,
  })
);

export const STATUS: Record<ResourceStatus, { label: string; tone: Tone }> = {
  Draft: { label: 'Draft', tone: 'neutral' },
  Submitted: { label: 'Waiting for review', tone: 'info' },
  InReview: { label: 'In review', tone: 'info' },
  ChangesRequested: { label: 'Changes requested', tone: 'warning' },
  Approved: { label: 'Approved', tone: 'success' },
  Scheduled: { label: 'Scheduled', tone: 'success' },
  Published: { label: 'Published', tone: 'success' },
  Rejected: { label: 'Not approved', tone: 'danger' },
  Archived: { label: 'Withdrawn', tone: 'neutral' },
};

export const VERSION_STATUS: Record<VersionStatus, string> = {
  Draft: 'Draft',
  Submitted: 'Waiting for review',
  InReview: 'In review',
  ChangesRequested: 'Changes requested',
  Approved: 'Approved',
  Scheduled: 'Scheduled',
  Published: 'Live',
  Superseded: 'Replaced',
  Rejected: 'Not approved',
};

export const ACCESS: Record<AccessLevel, { label: string; hint: string }> = {
  Premium: { label: 'Premium', hint: 'Needs a plan. Others see the preview, if there is one.' },
  Free: { label: 'Free sample', hint: 'Open to everyone. One per sub-strand.' },
  StaffOnly: { label: 'Staff only', hint: 'Never shown to learners.' },
};

export const LICENCES: Record<LicenceType, { label: string; hint: string }> = {
  PhronesisOriginal: { label: 'Phronesis original', hint: 'Made by Phronesis.' },
  ContributorLicence: {
    label: "Teacher's own work",
    hint: 'The teacher keeps ownership and licenses it under the teacher agreement.',
  },
  ThirdPartyLicence: {
    label: 'Used with permission',
    hint: "Someone else's work. Identify the written permission.",
  },
  OpenLicence: { label: 'Open licence', hint: 'e.g. CC BY 4.0. Name the licence.' },
};

export const EXAM_KINDS: Record<ExamKind, string> = {
  PastPaper: 'National past paper',
  Mock: 'Mock',
  EndOfTerm: 'End of term',
  Opener: 'Opener',
  CountyOrZonal: 'County or zonal',
  PhronesisOriginal: 'Phronesis original',
};

export const VIDEO_STATE: Record<VideoState, { label: string; tone: Tone }> = {
  Uploading: { label: 'Uploading', tone: 'info' },
  Processing: { label: 'Processing', tone: 'info' },
  Ready: { label: 'Ready', tone: 'success' },
  Failed: { label: "Couldn't be processed", tone: 'danger' },
};

export const isVideoType = (t: ResourceType) => t === 'Video' || t === 'Animation';
export const isExamPaper = (t: ResourceType) => t === 'PastPaper' || t === 'Exam';

/** The author may change it: a draft, or a version sent back for changes. */
export const isEditable = (s: ResourceStatus) => s === 'Draft' || s === 'ChangesRequested';

/** The newest version: the one being written, reviewed or, if nothing newer, live. */
export function workingVersion(r: Resource) {
  return r.versions[r.versions.length - 1]!;
}

export function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function minutesLabel(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
