import type { Tone } from '@/components/ui/display';
import type { StudioMode } from '@/features/content/content';
import type { components, paths } from '@/lib/api/schema';

export type QuestionDetail = components['schemas']['QuestionDetail'];
export type QuestionSummary = components['schemas']['QuestionSummary'];
export type QuestionType = components['schemas']['QuestionType'];
export type Difficulty = components['schemas']['Difficulty'];
export type QuestionStatus = components['schemas']['QuestionStatus'];
export type QuestionRequest = components['schemas']['QuestionRequest'];
export type AnswerKey = components['schemas']['AnswerKey'];

type AdminQuestionPath = Extract<keyof paths, `/api/v1/admin/questions${string}`>;

/**
 * The route for this mode. Staff (content.manage) use the whole bank at /admin/questions; teachers
 * (content.contribute) work on their own questions at /me/questions, which takes the same requests.
 */
export function bankPath<P extends AdminQuestionPath>(mode: StudioMode, path: P): P {
  return (
    mode === 'staff' ? path : path.replace('/api/v1/admin/questions', '/api/v1/me/questions')
  ) as P;
}

/** Where a question opens: the bank, a question, or a new one. */
export function bankHref(mode: StudioMode, id?: string | 'new'): string {
  const base = mode === 'staff' ? '/staff/questions' : '/teach/questions';
  return id ? `${base}/${id}` : base;
}

export const QUESTION_TYPES: Record<QuestionType, { label: string; hint: string }> = {
  MultipleChoice: { label: 'Multiple choice', hint: 'One right option, marked automatically.' },
  MultipleSelect: {
    label: 'Multiple select',
    hint: 'Several right options. Part marks for each right one chosen, less one share for each wrong one.',
  },
  TrueFalse: { label: 'True or false', hint: 'A statement learners judge, marked automatically.' },
  ShortAnswer: {
    label: 'Short answer',
    hint: 'A word or phrase. With accepted answers it is marked automatically (case and spacing ignored); without, a person marks it.',
  },
  LongAnswer: {
    label: 'Long answer',
    hint: 'A written answer, always marked by a person using your grading guide.',
  },
  Matching: {
    label: 'Matching',
    hint: 'Pair each prompt with its answer. Part marks for each right pair.',
  },
  Ordering: {
    label: 'Ordering',
    hint: 'Put items in order. Part marks for each item in its right place.',
  },
};

export const QUESTION_TYPE_OPTIONS = (Object.keys(QUESTION_TYPES) as QuestionType[]).map(
  (value) => ({ value, label: QUESTION_TYPES[value].label })
);

export const DIFFICULTY: Record<Difficulty, { label: string; tone: Tone }> = {
  Easy: { label: 'Easy', tone: 'success' },
  Medium: { label: 'Medium', tone: 'gold' },
  Hard: { label: 'Hard', tone: 'danger' },
};

export const DIFFICULTY_OPTIONS = (Object.keys(DIFFICULTY) as Difficulty[]).map((value) => ({
  value,
  label: DIFFICULTY[value].label,
}));

/** The limits the API applies (Question.cs), so the editor can say them before saving. */
export const LIMITS = {
  stem: 4000,
  text: 4000,
  option: 500,
  marks: 100,
  options: { MultipleChoice: 8, MultipleSelect: 10 },
  accepted: 10,
  pairs: 10,
  items: 10,
} as const;
