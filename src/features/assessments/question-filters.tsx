'use client';

import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { useReferenceData } from '@/features/people/reference';
import { useApi } from '@/lib/api/provider';
import {
  DIFFICULTY_OPTIONS,
  QUESTION_TYPE_OPTIONS,
  type Difficulty,
  type QuestionType,
} from './questions';

/** What the bank can be narrowed to. The API takes the same filters for staff and for teachers' own questions. */
export interface QuestionQuery {
  type?: QuestionType;
  difficulty?: Difficulty;
  grade?: number;
  subject?: string;
  topic?: string;
}

const ANY = 'any';

export const isFiltered = (q: QuestionQuery) =>
  q.type != null || q.difficulty != null || q.grade != null || q.subject != null || q.topic != null;

/** Kind, difficulty, grade, subject and sub-strand. Sub-strands come from the chosen grade's subject outline. */
export function QuestionFilters({
  value: q,
  onChange,
}: {
  value: QuestionQuery;
  onChange: (next: QuestionQuery) => void;
}) {
  const api = useApi();
  const reference = useReferenceData();
  const grades = reference.data?.grades ?? [];
  const offered =
    q.grade == null
      ? grades.flatMap((g) => g.subjects)
      : (grades.find((g) => Number(g.number) === q.grade)?.subjects ?? []);
  const subjects = [...new Map(offered.map((s) => [s.code, s.name]))]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const outline = api.query.useQuery(
    'get',
    '/api/v1/curriculum/grades/{grade}/subjects/{code}',
    { params: { path: { grade: q.grade ?? 0, code: q.subject ?? '' } } },
    { enabled: q.grade != null && q.subject != null }
  );
  const subStrands =
    outline.data?.strands.flatMap((s) =>
      s.subStrands.map((sub) => ({ value: sub.id, label: `${sub.number} ${sub.name}` }))
    ) ?? [];
  const pick = <T,>(v: string) => (v === ANY ? undefined : (v as T));

  return (
    <>
      <Field label="Kind" className="w-48">
        <Select
          options={[{ value: ANY, label: 'Any kind' }, ...QUESTION_TYPE_OPTIONS]}
          value={q.type ?? ANY}
          onValueChange={(v) => onChange({ ...q, type: pick<QuestionType>(v) })}
        />
      </Field>
      <Field label="Difficulty" className="w-40">
        <Select
          options={[{ value: ANY, label: 'Any difficulty' }, ...DIFFICULTY_OPTIONS]}
          value={q.difficulty ?? ANY}
          onValueChange={(v) => onChange({ ...q, difficulty: pick<Difficulty>(v) })}
        />
      </Field>
      <Field label="Grade" className="w-36">
        <Select
          options={[
            { value: ANY, label: 'Any grade' },
            ...grades.map((g) => ({ value: String(g.number), label: g.name })),
          ]}
          value={q.grade == null ? ANY : String(q.grade)}
          onValueChange={(v) => {
            const grade = v === ANY ? undefined : Number(v);
            const keeps =
              grade == null ||
              grades
                .find((g) => Number(g.number) === grade)
                ?.subjects.some((s) => s.code === q.subject);
            onChange({ ...q, grade, subject: keeps ? q.subject : undefined, topic: undefined });
          }}
        />
      </Field>
      <Field label="Subject" className="w-56">
        <Select
          options={[{ value: ANY, label: 'Any subject' }, ...subjects]}
          value={q.subject ?? ANY}
          onValueChange={(v) => onChange({ ...q, subject: pick<string>(v), topic: undefined })}
        />
      </Field>
      <Field
        label="Sub-strand"
        className="w-72"
        hint={
          q.grade == null || q.subject == null ? 'Choose a grade and subject first.' : undefined
        }
      >
        <Select
          options={[{ value: ANY, label: 'Any sub-strand' }, ...subStrands]}
          value={q.topic ?? ANY}
          disabled={q.grade == null || q.subject == null}
          onValueChange={(v) => onChange({ ...q, topic: pick<string>(v) })}
        />
      </Field>
    </>
  );
}
