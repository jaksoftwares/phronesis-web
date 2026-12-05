import type { StudioMode } from '@/features/content/content';
import type { components, paths } from '@/lib/api/schema';

export type AssessmentDetail = components['schemas']['AssessmentDetail'];
export type AssessmentKind = components['schemas']['AssessmentKind'];
export type AnswerRelease = components['schemas']['AnswerRelease'];
export type AssessmentVersionView = components['schemas']['AssessmentVersionView'];

type AdminAssessmentPath = Extract<keyof paths, `/api/v1/admin/assessments${string}`>;

/** The route for this mode: staff use /admin/assessments, teachers /me/assessments (same requests). */
export function assessmentPath<P extends AdminAssessmentPath>(mode: StudioMode, path: P): P {
  return (
    mode === 'staff' ? path : path.replace('/api/v1/admin/assessments', '/api/v1/me/assessments')
  ) as P;
}

/** Where an assessment opens to choose its questions and settings. */
export function assessmentHref(mode: StudioMode, id: string): string {
  return `${mode === 'staff' ? '/staff/assessments' : '/teach/assessments'}/${id}`;
}

export const ASSESSMENT_KINDS: Record<AssessmentKind, { label: string; hint: string }> = {
  TopicalExercise: {
    label: 'Topical exercise',
    hint: 'Practice on one topic. No time limit unless you set one; answers straight after handing in.',
  },
  TimedTest: {
    label: 'Timed test',
    hint: 'A test against the clock, usually one attempt. Published as an exam.',
  },
  MockExam: {
    label: 'Mock exam',
    hint: 'A full exam under exam conditions, usually one attempt. Published as an exam.',
  },
};

export const ASSESSMENT_KIND_OPTIONS = (Object.keys(ASSESSMENT_KINDS) as AssessmentKind[]).map(
  (value) => ({
    value,
    label: ASSESSMENT_KINDS[value].label,
    description: ASSESSMENT_KINDS[value].hint,
  })
);

export const ANSWER_RELEASE: Record<AnswerRelease, { label: string; hint: string }> = {
  AfterSubmit: {
    label: 'As soon as they hand in',
    hint: 'Each learner sees the right answers and explanations once their attempt is marked.',
  },
  AfterClose: {
    label: 'After it closes',
    hint: 'Everyone sees the answers once the closing time has passed. Needs a closing time.',
  },
  Never: { label: 'Never', hint: 'Learners see their score but not the right answers.' },
};

/** The limits the API applies (Assessment.cs). */
export const ASSESSMENT_LIMITS = {
  timeLimit: 300,
  attempts: 10,
  questions: 200,
  instructions: 4000,
};

/** An API time as the value of a datetime-local input, in the person's own time zone. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local input's value as an API time, or null when empty. */
export function fromLocalInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}
