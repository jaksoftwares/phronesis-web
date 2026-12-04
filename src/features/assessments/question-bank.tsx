'use client';

import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Badge } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import type { StudioMode } from '@/features/content/content';
import { useReferenceData } from '@/features/people/reference';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import {
  DIFFICULTY,
  DIFFICULTY_OPTIONS,
  QUESTION_TYPES,
  QUESTION_TYPE_OPTIONS,
  bankHref,
  type Difficulty,
  type QuestionSummary,
  type QuestionType,
} from './questions';

const ANY = 'any';

/** Staff Console → Question bank, or Teacher Arena → My questions: questions to build assessments from. */
export function QuestionBank({ mode }: { mode: StudioMode }) {
  const api = useApi();
  const reference = useReferenceData();
  const [type, setType] = useState<QuestionType | typeof ANY>(ANY);
  const [difficulty, setDifficulty] = useState<Difficulty | typeof ANY>(ANY);
  const [grade, setGrade] = useState<string>(ANY);
  const [subject, setSubject] = useState<string>(ANY);
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const reset = () => setPage(1);

  const staffList = api.query.useQuery(
    'get',
    '/api/v1/admin/questions',
    {
      params: {
        query: {
          type: type === ANY ? undefined : type,
          difficulty: difficulty === ANY ? undefined : difficulty,
          grade: grade === ANY ? undefined : Number(grade),
          subject: subject === ANY ? undefined : subject,
          search: query || undefined,
          archived,
          page,
          size: 20,
        },
      },
    },
    { enabled: mode === 'staff' }
  );
  const mineList = api.query.useQuery(
    'get',
    '/api/v1/me/questions',
    { params: { query: { search: query || undefined, archived, page, size: 20 } } },
    { enabled: mode === 'teacher' }
  );
  const list = mode === 'staff' ? staffList : mineList;
  const pagination = list.data?.meta.pagination;
  const filtered =
    query !== '' ||
    archived ||
    (mode === 'staff' && (type !== ANY || difficulty !== ANY || grade !== ANY || subject !== ANY));

  const grades = reference.data?.grades ?? [];
  const subjectNames = new Map(grades.flatMap((g) => g.subjects).map((s) => [s.code, s.name]));
  const subjectOptions = [...subjectNames]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const columns: readonly Column<QuestionSummary>[] = [
    {
      key: 'question',
      header: 'Question',
      cell: (q) => (
        <div className="flex max-w-xl flex-col">
          <NextLink
            href={bankHref(mode, q.id)}
            className="text-crimson line-clamp-2 font-semibold hover:underline"
          >
            {q.stem}
          </NextLink>
          <span className="text-body-s text-ink-3">
            {q.reference} · {QUESTION_TYPES[q.type].label}
          </span>
        </div>
      ),
    },
    { key: 'marks', header: 'Marks', cell: (q) => Number(q.marks) },
    {
      key: 'difficulty',
      header: 'Difficulty',
      cell: (q) => (
        <Badge tone={DIFFICULTY[q.difficulty].tone}>{DIFFICULTY[q.difficulty].label}</Badge>
      ),
    },
    {
      key: 'curriculum',
      header: 'Grades and subjects',
      cell: (q) =>
        q.grades.length || q.subjectCodes.length ? (
          <span className="text-body-s">
            {[
              q.grades.map((g) => `Grade ${Number(g)}`).join(', '),
              q.subjectCodes.map((c) => subjectNames.get(c) ?? c).join(', '),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        ) : (
          <span className="text-body-s text-ink-3">Not placed yet</span>
        ),
    },
    ...(mode === 'staff'
      ? [{ key: 'author', header: 'Author', cell: (q: QuestionSummary) => q.author.name }]
      : []),
    {
      key: 'updated',
      header: 'Changed',
      cell: (q) => <span className="whitespace-nowrap">{formatDate(q.updatedAt)}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        title={mode === 'staff' ? 'Question bank' : 'My questions'}
        description={
          mode === 'staff'
            ? 'Questions that topical exercises, timed tests and mock exams are built from. Each is placed in the curriculum and keeps its earlier versions.'
            : 'Questions for the assessments you write. Each is reviewed with the assessment it is used in.'
        }
        actions={
          <Button asChild>
            <NextLink href={bankHref(mode, 'new')}>New question</NextLink>
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <form
          className="flex items-end gap-2"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
            reset();
          }}
        >
          <Field label="Search wording or references" className="w-72">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. fractions or Q000042"
            />
          </Field>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        {mode === 'staff' ? (
          <>
            <Field label="Kind" className="w-48">
              <Select
                options={[{ value: ANY, label: 'Any kind' }, ...QUESTION_TYPE_OPTIONS]}
                value={type}
                onValueChange={(v) => {
                  setType(v as QuestionType | typeof ANY);
                  reset();
                }}
              />
            </Field>
            <Field label="Difficulty" className="w-40">
              <Select
                options={[{ value: ANY, label: 'Any difficulty' }, ...DIFFICULTY_OPTIONS]}
                value={difficulty}
                onValueChange={(v) => {
                  setDifficulty(v as Difficulty | typeof ANY);
                  reset();
                }}
              />
            </Field>
            <Field label="Grade" className="w-36">
              <Select
                options={[
                  { value: ANY, label: 'Any grade' },
                  ...grades.map((g) => ({ value: String(g.number), label: g.name })),
                ]}
                value={grade}
                onValueChange={(v) => {
                  setGrade(v);
                  reset();
                }}
              />
            </Field>
            <Field label="Subject" className="w-56">
              <Select
                options={[{ value: ANY, label: 'Any subject' }, ...subjectOptions]}
                value={subject}
                onValueChange={(v) => {
                  setSubject(v);
                  reset();
                }}
              />
            </Field>
          </>
        ) : null}
        <Switch
          label="Archived questions"
          checked={archived}
          onCheckedChange={(on) => {
            setArchived(on);
            reset();
          }}
        />
      </div>
      <DataTable
        caption={mode === 'staff' ? 'Questions' : 'Your questions'}
        captionHidden
        columns={columns}
        rows={list.data?.data}
        rowKey={(q) => q.id}
        loading={list.isPending}
        error={list.isError ? list.error : undefined}
        onRetry={() => void list.refetch()}
        empty={
          <EmptyState title={filtered ? 'Nothing matches' : 'No questions yet'}>
            {filtered ? 'Try another search or filter.' : 'Write one with "New question".'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="questions"
            />
          ) : null
        }
      />
    </>
  );
}
