'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Search, UserMinus } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { subjectName, useReferenceData, type ReferenceData } from '@/features/people/reference';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import { usePermission } from '@/lib/session/session-provider';
import { ProgressReport } from './workspace';

type Learner = components['schemas']['LearnerListItem'];
type Assignment = components['schemas']['AssignmentView'];

const ANY = 'any';
const ASSIGNMENTS = '/api/v1/admin/teacher-assignments';

function gradeName(data: ReferenceData | undefined, grade: number | string): string {
  return data?.grades.find((g) => Number(g.number) === Number(grade))?.name ?? `Grade ${grade}`;
}

/** Staff Console → Learners: find a learner by name, email or admission number. */
export function LearnersList() {
  const api = useApi();
  const reference = useReferenceData();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [grade, setGrade] = useState(ANY);
  const [page, setPage] = useState(1);
  const learners = api.query.useQuery('get', '/api/v1/admin/learners', {
    params: {
      query: {
        search: search || undefined,
        grade: grade === ANY ? undefined : Number(grade),
        page,
        size: 20,
      },
    },
  });
  const pagination = learners.data?.meta.pagination;

  const columns: readonly Column<Learner>[] = [
    {
      key: 'name',
      header: 'Learner',
      cell: (l) => (
        <div className="flex flex-col">
          <NextLink
            href={`/staff/learners/${l.id}`}
            className="text-crimson font-semibold hover:underline"
          >
            {l.name}
          </NextLink>
          <span className="text-body-s text-ink-3">{l.email}</span>
        </div>
      ),
    },
    { key: 'admission', header: 'Admission number', cell: (l) => l.admissionNumber },
    { key: 'grade', header: 'Grade', cell: (l) => gradeName(reference.data, l.grade) },
    {
      key: 'teachers',
      header: 'Teachers',
      cell: (l) =>
        Number(l.teachersAssigned) === 0 ? (
          <span className="text-ink-3">None yet</span>
        ) : (
          Number(l.teachersAssigned)
        ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (l) =>
        l.status === 'Active' ? (
          <Badge tone="success">Active</Badge>
        ) : (
          <Badge tone="neutral">Withdrawn</Badge>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Learners"
        description="Every learner with a profile. Open one to see their progress and the teachers assigned to them."
      />
      <form
        role="search"
        className="mb-5 grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
          setPage(1);
        }}
      >
        <Field label="Name, email or admission number">
          <Input
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field label="Grade">
          <Select
            options={[
              { value: ANY, label: 'Any grade' },
              ...(reference.data?.grades ?? []).map((g) => ({
                value: String(g.number),
                label: g.name,
              })),
            ]}
            value={grade}
            onValueChange={(v) => {
              setGrade(v);
              setPage(1);
            }}
          />
        </Field>
        <Button type="submit" variant="secondary" leadingIcon={<Search aria-hidden="true" />}>
          Search
        </Button>
      </form>
      <DataTable
        caption="Learners"
        captionHidden
        columns={columns}
        rows={learners.data?.data}
        rowKey={(l) => l.id}
        loading={learners.isPending}
        error={learners.isError ? learners.error : undefined}
        onRetry={() => void learners.refetch()}
        empty={
          <EmptyState title={search || grade !== ANY ? 'No learner matches' : 'No learners yet'}>
            {search || grade !== ANY
              ? 'Check the spelling, or search by part of the admission number.'
              : 'Learners appear here once they complete their profile.'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="learners"
            />
          ) : null
        }
      />
    </>
  );
}

/** Staff Console → Learners → one learner: their teachers by subject (D-033) and their progress. */
export function LearnerDetail({ id }: { id: string }) {
  const api = useApi();
  const reference = useReferenceData();
  const canAssign = usePermission('learners.assign_teachers');
  const learner = api.query.useQuery('get', '/api/v1/admin/learners/{learnerId}', {
    params: { path: { learnerId: id } },
  });
  const report = api.query.useQuery('get', '/api/v1/admin/learners/{learnerId}/progress', {
    params: { path: { learnerId: id } },
  });

  const crumbs = (
    <Breadcrumbs
      className="mb-3"
      items={[{ label: 'Learners', href: '/staff/learners' }, { label: 'Learner' }]}
    />
  );
  if (learner.isPending) return <Skeleton className="h-96 w-full" />;
  if (learner.isError)
    return (
      <>
        {crumbs}
        <ErrorState error={learner.error} onRetry={() => void learner.refetch()} />
      </>
    );
  const l = learner.data;
  return (
    <>
      {crumbs}
      <PageHeader
        title={l.name}
        description={`${l.admissionNumber} · ${gradeName(reference.data, l.grade)}${
          l.status === 'Withdrawn' ? ' · Withdrawn' : ''
        }`}
      />
      <div className="flex flex-col gap-5">
        {canAssign ? <TeachersCard learner={l} reference={reference.data} /> : null}
        <section aria-label="Progress" className="flex flex-col gap-3">
          <h2 className="text-h3 text-ink">Progress</h2>
          {report.isPending ? (
            <Skeleton className="h-64 w-full max-w-6xl" />
          ) : report.isError ? (
            <ErrorState error={report.error} onRetry={() => void report.refetch()} />
          ) : (
            <ProgressReport report={report.data} />
          )}
        </section>
      </div>
    </>
  );
}

function TeachersCard({
  learner: l,
  reference,
}: {
  learner: Learner;
  reference: ReferenceData | undefined;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const assignments = api.query.useQuery('get', ASSIGNMENTS, {
    params: { query: { learner: l.id } },
  });
  const [ending, setEnding] = useState<Assignment | null>(null);

  // The learner's chosen subjects; if they haven't chosen, everything offered in their grade.
  const offered = reference?.grades.find((g) => Number(g.number) === Number(l.grade))?.subjects;
  const subjects = (
    l.subjectCodes.length > 0
      ? l.subjectCodes.map((code) => ({ value: code, label: subjectName(reference, code) }))
      : (offered ?? []).map((s) => ({ value: s.code, label: s.name }))
  ).sort((a, b) => a.label.localeCompare(b.label));

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', ASSIGNMENTS).queryKey.slice(0, 2),
      }),
      queryClient.invalidateQueries({
        queryKey: api.query
          .queryOptions('get', '/api/v1/admin/learners/{learnerId}', {
            params: { path: { learnerId: l.id } },
          })
          .queryKey.slice(0, 2),
      }),
      queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', '/api/v1/admin/learners').queryKey.slice(0, 2),
      }),
    ]);
  }

  async function end() {
    if (!ending) return;
    try {
      await api.fetch.DELETE(`${ASSIGNMENTS}/{id}`, { params: { path: { id: ending.id } } });
      toast.success(`${ending.teacherName} no longer teaches ${l.name} ${ending.subjectName}.`);
      await refresh();
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  const rows = assignments.data ?? [];
  return (
    <Card className="max-w-6xl">
      <CardHeader
        title="Teachers"
        description="A teacher assigned for a subject follows this learner's progress in that subject only."
      />
      <CardBody className="flex flex-col gap-5">
        {assignments.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : assignments.isError ? (
          <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} />
        ) : rows.length === 0 ? (
          <p className="text-body-s text-ink-3">No teacher assigned yet.</p>
        ) : (
          <ul aria-label="Assigned teachers">
            {rows.map((a) => (
              <li
                key={a.id}
                className="border-line flex items-center gap-3 border-b py-2.5 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-body text-ink font-semibold">{a.subjectName}</p>
                  <p className="text-body-s text-ink-2">
                    {a.teacherName} · since {formatDate(a.assignedAt)}
                  </p>
                </div>
                <IconButton
                  icon={<UserMinus aria-hidden="true" />}
                  label={`End ${a.teacherName}'s ${a.subjectName} assignment`}
                  variant="tertiary"
                  onClick={() => setEnding(a)}
                />
              </li>
            ))}
          </ul>
        )}
        {l.status === 'Active' ? (
          <AssignForm learner={l} subjects={subjects} onAssigned={refresh} />
        ) : (
          <p className="text-body-s text-ink-3">
            This learner has withdrawn, so no new teacher can be assigned.
          </p>
        )}
      </CardBody>
      <ConfirmDialog
        open={ending != null}
        onOpenChange={(open) => !open && setEnding(null)}
        title="End this assignment?"
        description={
          ending
            ? `${ending.teacherName} will stop seeing ${l.name}'s ${ending.subjectName} progress. The record is kept.`
            : ''
        }
        confirmLabel="End assignment"
        tone="destructive"
        onConfirm={end}
      />
    </Card>
  );
}

function AssignForm({
  learner: l,
  subjects,
  onAssigned,
}: {
  learner: Learner;
  subjects: { value: string; label: string }[];
  onAssigned: () => Promise<void>;
}) {
  const api = useApi();
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [busy, setBusy] = useState(false);
  const qualified = api.query.useQuery(
    'get',
    `${ASSIGNMENTS}/qualified-teachers`,
    { params: { query: { learner: l.id, subject } } },
    { enabled: subject !== '' }
  );
  const teachers = qualified.data ?? [];
  const subjectLabel = subjects.find((s) => s.value === subject)?.label ?? subject;

  async function assign() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(ASSIGNMENTS, {
        body: { teacherUserId: teacher, learnerId: l.id, subjectCode: subject },
      });
      toast.success(`${data?.teacherName ?? 'The teacher'} now teaches ${l.name} ${subjectLabel}.`);
      setTeacher('');
      setSubject('');
      await onAssigned();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      aria-label="Assign a teacher"
      className="border-line grid gap-4 border-t pt-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        if (subject && teacher) void assign();
      }}
    >
      <Field label="Subject">
        <Select
          options={subjects}
          placeholder="Choose a subject"
          value={subject || undefined}
          onValueChange={(v) => {
            setSubject(v);
            setTeacher('');
          }}
        />
      </Field>
      <Field
        label="Teacher"
        hint={
          subject === ''
            ? 'Choose a subject first.'
            : qualified.isSuccess && teachers.length === 0
              ? `No active teacher teaches ${subjectLabel} in this grade yet.`
              : 'Active teachers of this subject in the learner’s grade, with how many learners each has.'
        }
      >
        <Select
          options={teachers.map((t) => ({
            value: t.userId,
            label: `${t.name} · ${Number(t.learnersAssigned) === 1 ? '1 learner' : `${Number(t.learnersAssigned)} learners`}`,
          }))}
          placeholder={qualified.isFetching ? 'Loading teachers…' : 'Choose a teacher'}
          value={teacher || undefined}
          disabled={subject === '' || teachers.length === 0}
          onValueChange={setTeacher}
        />
      </Field>
      <Button type="submit" loading={busy} disabled={!subject || !teacher}>
        Assign teacher
      </Button>
    </form>
  );
}

/** Teacher Arena → My learners: the learners staff assigned to them, with the subjects. */
export function MyLearners() {
  const api = useApi();
  const reference = useReferenceData();
  const list = api.query.useQuery('get', '/api/v1/teacher/learners');

  const header = (
    <PageHeader
      title="My learners"
      description="Learners you're assigned to, by subject. You see their progress in those subjects only."
    />
  );
  if (list.isPending)
    return (
      <>
        {header}
        <Skeleton className="h-64 w-full max-w-4xl" />
      </>
    );
  if (list.isError)
    return (
      <>
        {header}
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      </>
    );

  const learners = new Map<string, { name: string; grade: number; subjects: Assignment[] }>();
  for (const a of list.data) {
    const entry = learners.get(a.learnerId) ?? {
      name: a.learnerName,
      grade: Number(a.grade),
      subjects: [],
    };
    entry.subjects.push(a);
    learners.set(a.learnerId, entry);
  }
  const sorted = [...learners].sort(([, a], [, b]) => a.name.localeCompare(b.name));

  return (
    <>
      {header}
      {sorted.length === 0 ? (
        <EmptyState title="No learners yet">
          Staff assign learners to you for the subjects and grades you teach. They appear here when
          they do.
        </EmptyState>
      ) : (
        <Card className="max-w-4xl">
          <CardBody>
            <ul aria-label="My learners">
              {sorted.map(([id, l]) => (
                <li
                  key={id}
                  className="border-line flex flex-wrap items-center gap-3 border-b py-3 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <NextLink
                      href={`/teach/learners/${id}`}
                      className="text-crimson font-semibold hover:underline"
                    >
                      {l.name}
                    </NextLink>
                    <p className="text-body-s text-ink-3">{gradeName(reference.data, l.grade)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {l.subjects.map((s) => (
                      <Badge key={s.id} tone="brand">
                        {s.subjectName}
                      </Badge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
    </>
  );
}

/** Teacher Arena → My learners → one learner's progress, in the teacher's subjects only. */
export function AssignedLearnerProgress({ learnerId }: { learnerId: string }) {
  const api = useApi();
  const reference = useReferenceData();
  const report = api.query.useQuery('get', '/api/v1/teacher/learners/{learnerId}/progress', {
    params: { path: { learnerId } },
  });
  const crumbs = (
    <Breadcrumbs
      className="mb-3"
      items={[{ label: 'My learners', href: '/teach/learners' }, { label: 'Progress' }]}
    />
  );
  if (report.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (report.isError)
    return (
      <>
        {crumbs}
        <ErrorState error={report.error} onRetry={() => void report.refetch()} />
      </>
    );
  return (
    <>
      {crumbs}
      <PageHeader
        title={report.data.name}
        description={`${gradeName(reference.data, report.data.grade)} · progress in the subjects you teach them`}
      />
      <ProgressReport report={report.data} />
    </>
  );
}

/** Family → a linked learner's progress, when the link allows it (D-020). */
export function LinkedLearnerProgress({ learnerId }: { learnerId: string }) {
  const api = useApi();
  const reference = useReferenceData();
  const report = api.query.useQuery('get', '/api/v1/guardian/learners/{learnerId}/progress', {
    params: { path: { learnerId } },
  });
  const crumbs = (
    <Breadcrumbs
      className="mb-3"
      items={[{ label: 'Your learners', href: '/family' }, { label: 'Progress' }]}
    />
  );
  if (report.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (report.isError)
    return (
      <>
        {crumbs}
        <ErrorState error={report.error} onRetry={() => void report.refetch()} />
      </>
    );
  return (
    <>
      {crumbs}
      <PageHeader
        title={`${report.data.name}'s progress`}
        description={`${gradeName(reference.data, report.data.grade)} · how much of each subject they've finished, how their assessments went, and what they did when.`}
      />
      <ProgressReport report={report.data} />
    </>
  );
}
