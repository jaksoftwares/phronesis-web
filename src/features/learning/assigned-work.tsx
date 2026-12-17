'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Plus, Search, Trash2 } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { ConfirmDialog, Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { RESOURCE_TYPES } from '@/features/content/content';
import { fromLocalInput } from '@/features/assessments/assessments';
import { useReferenceData, type ReferenceData } from '@/features/people/reference';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime } from '@/lib/format';

type LearnerWork = components['schemas']['LearnerWorkItem'];
type TeacherWork = components['schemas']['TeacherWorkItem'];
type WorkState = components['schemas']['WorkState'];
type Assignment = components['schemas']['AssignmentView'];

const MAX_NOTE = 500;
const WORK = '/api/v1/teacher/work';

export const WORK_STATE: Record<
  WorkState,
  { label: string; tone: 'neutral' | 'info' | 'success' }
> = {
  NotStarted: { label: 'Not started', tone: 'neutral' },
  Started: { label: 'Started', tone: 'info' },
  Done: { label: 'Done', tone: 'success' },
};

function overdue(w: { dueAt?: string | null; state: WorkState }): boolean {
  return w.state !== 'Done' && w.dueAt != null && new Date(w.dueAt).getTime() < Date.now();
}

function gradeName(data: ReferenceData | undefined, grade: number | string): string {
  return data?.grades.find((g) => Number(g.number) === Number(grade))?.name ?? `Grade ${grade}`;
}

/** Learn → Home: work teachers have set, due soonest first. Shows nothing when there is none. */
export function AssignedWorkCard() {
  const api = useApi();
  const work = api.query.useQuery('get', '/api/v1/me/learning/assigned-work');
  if (work.isPending || (work.isSuccess && work.data.length === 0)) return null;
  return (
    <Card className="lg:col-span-2">
      <CardHeader title="Assigned work" description="Set by your teachers." />
      <CardBody>
        {work.isError ? (
          <ErrorState error={work.error} onRetry={() => void work.refetch()} />
        ) : (
          <ul aria-label="Assigned work">
            {work.data.map((w) => (
              <WorkRow key={w.id} w={w} />
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function WorkRow({ w }: { w: LearnerWork }) {
  const state = WORK_STATE[w.state];
  return (
    <li className="border-line flex flex-wrap items-start gap-3 border-b py-3 last:border-b-0">
      <ClipboardList aria-hidden className="text-ink-3 mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <NextLink
          href={`/learn/library/${w.resourceId}`}
          className="text-body text-ink hover:text-crimson font-semibold hover:underline"
        >
          {w.title}
        </NextLink>
        <p className="text-body-s text-ink-3">
          {[
            RESOURCE_TYPES[w.type].label,
            w.subjectName,
            `from ${w.teacherName}`,
            w.dueAt ? `due ${formatDateTime(w.dueAt)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {w.note ? (
          <p className="text-body-s text-ink-2 mt-1 whitespace-pre-line">{w.note}</p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {w.scorePercent != null ? (
          <span className="text-body text-ink font-semibold tabular-nums">
            {Number(w.scorePercent)}%
          </span>
        ) : null}
        {overdue(w) ? <Badge tone="danger">Overdue</Badge> : null}
        <Badge tone={state.tone}>{state.label}</Badge>
      </div>
    </li>
  );
}

/** Teacher Arena → Assigned work: what the teacher has set, and how each learner is getting on. */
export function MyWork() {
  const api = useApi();
  const queryClient = useQueryClient();
  const reference = useReferenceData();
  const learners = api.query.useQuery('get', '/api/v1/teacher/learners');
  const work = api.query.useQuery('get', WORK);
  const [setting, setSetting] = useState(false);
  const [withdrawing, setWithdrawing] = useState<TeacherWork | null>(null);
  const hasLearners = (learners.data?.length ?? 0) > 0;

  async function withdraw() {
    if (!withdrawing) return;
    try {
      await api.fetch.DELETE(`${WORK}/{id}`, { params: { path: { id: withdrawing.id } } });
      toast.success('Work withdrawn.');
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', WORK).queryKey,
      });
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  const body = (() => {
    if (work.isPending || learners.isPending) return <Skeleton className="h-64 w-full max-w-4xl" />;
    if (learners.isError)
      return <ErrorState error={learners.error} onRetry={() => void learners.refetch()} />;
    if (work.isError) return <ErrorState error={work.error} onRetry={() => void work.refetch()} />;
    if (!hasLearners)
      return (
        <EmptyState title="No learners yet">
          You can set work once staff assign learners to you. They appear under My learners.
        </EmptyState>
      );
    if (work.data.length === 0)
      return (
        <EmptyState
          title="No work set"
          action={
            <Button leadingIcon={<Plus aria-hidden="true" />} onClick={() => setSetting(true)}>
              Set work
            </Button>
          }
        >
          Set notes, a video or an assessment from the library for your learners, with a due date if
          you like.
        </EmptyState>
      );
    return (
      <ul className="flex max-w-4xl flex-col gap-4" aria-label="Work you've set">
        {work.data.map((w) => {
          const done = w.learners.filter((l) => l.state === 'Done').length;
          return (
            <li key={w.id}>
              <Card>
                <CardHeader
                  title={w.title}
                  description={[
                    RESOURCE_TYPES[w.type].label,
                    `${gradeName(reference.data, w.grade)} ${w.subjectName}`,
                    `set ${formatDate(w.setAt)}`,
                    w.dueAt ? `due ${formatDateTime(w.dueAt)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  action={
                    <IconButton
                      icon={<Trash2 aria-hidden="true" />}
                      label={`Withdraw ${w.title}`}
                      variant="tertiary"
                      onClick={() => setWithdrawing(w)}
                    />
                  }
                />
                <CardBody className="flex flex-col gap-3">
                  {w.note ? (
                    <p className="text-body-s text-ink-2 whitespace-pre-line">{w.note}</p>
                  ) : null}
                  <p className="text-body-s text-ink-2">
                    {done} of {w.learners.length} done
                  </p>
                  <ul aria-label={`Learners set ${w.title}`}>
                    {w.learners.map((l) => {
                      const state = WORK_STATE[l.state];
                      return (
                        <li
                          key={l.learnerId}
                          className="border-line flex items-center gap-3 border-b py-2 last:border-b-0"
                        >
                          <span className="text-body text-ink min-w-0 flex-1">{l.name}</span>
                          {l.scorePercent != null ? (
                            <span className="text-body-s text-ink font-semibold tabular-nums">
                              {Number(l.scorePercent)}%
                            </span>
                          ) : null}
                          {overdue({ dueAt: w.dueAt, state: l.state }) ? (
                            <Badge tone="danger">Overdue</Badge>
                          ) : null}
                          <Badge tone={state.tone}>{state.label}</Badge>
                        </li>
                      );
                    })}
                  </ul>
                </CardBody>
              </Card>
            </li>
          );
        })}
      </ul>
    );
  })();

  return (
    <>
      <PageHeader
        title="Assigned work"
        description="Resources you've set for your learners, and who has done them. A learner counts as done once they finish the resource or have an assessment marked."
        actions={
          hasLearners && (work.data?.length ?? 0) > 0 ? (
            <Button leadingIcon={<Plus aria-hidden="true" />} onClick={() => setSetting(true)}>
              Set work
            </Button>
          ) : null
        }
      />
      {body}
      {setting && learners.data ? (
        <SetWorkDialog
          assignments={learners.data}
          reference={reference.data}
          onClose={() => setSetting(false)}
        />
      ) : null}
      <ConfirmDialog
        open={withdrawing != null}
        onOpenChange={(open) => !open && setWithdrawing(null)}
        title="Withdraw this work?"
        description="Your learners stop seeing it. What they've already done stays in their progress."
        confirmLabel="Withdraw"
        tone="destructive"
        onConfirm={withdraw}
      />
    </>
  );
}

interface Group {
  key: string;
  grade: number;
  subjectCode: string;
  subjectName: string;
  learners: { id: string; name: string }[];
}

/** The teacher's learners grouped by grade and subject: work is set for one group at a time. */
function groupsOf(assignments: readonly Assignment[]): Group[] {
  const groups = new Map<string, Group>();
  for (const a of assignments) {
    const key = `${Number(a.grade)}:${a.subjectCode}`;
    const g = groups.get(key) ?? {
      key,
      grade: Number(a.grade),
      subjectCode: a.subjectCode,
      subjectName: a.subjectName,
      learners: [],
    };
    g.learners.push({ id: a.learnerId, name: a.learnerName });
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, learners: g.learners.sort((x, y) => x.name.localeCompare(y.name)) }))
    .sort((x, y) => x.grade - y.grade || x.subjectName.localeCompare(y.subjectName));
}

function SetWorkDialog({
  assignments,
  reference,
  onClose,
}: {
  assignments: readonly Assignment[];
  reference: ReferenceData | undefined;
  onClose: () => void;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const groups = groupsOf(assignments);
  const only = groups.length === 1 ? groups[0] : undefined;
  const [groupKey, setGroupKey] = useState(only?.key ?? '');
  const group = groups.find((g) => g.key === groupKey);
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set(only?.learners.map((l) => l.id) ?? [])
  );
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [resource, setResource] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);

  const resources = api.query.useQuery(
    'get',
    `${WORK}/resources`,
    {
      params: {
        query: {
          grade: group?.grade ?? 0,
          subject: group?.subjectCode ?? '',
          search: search || undefined,
          size: 20,
        },
      },
    },
    { enabled: group != null }
  );

  function choose(key: string) {
    setGroupKey(key);
    setChosen(new Set(groups.find((g) => g.key === key)?.learners.map((l) => l.id) ?? []));
    setResource('');
  }

  async function submit() {
    const found: Record<string, string> = {};
    if (!group) found.group = 'Choose the class to set work for.';
    if (chosen.size === 0) found.learnerIds = 'Choose at least one learner.';
    if (!resource) found.resourceId = 'Choose what to set.';
    setErrors(found);
    if (Object.keys(found).length > 0 || !group) return;
    setBusy(true);
    try {
      await api.fetch.POST(WORK, {
        body: {
          resourceId: resource,
          subjectCode: group.subjectCode,
          learnerIds: [...chosen],
          note: note.trim() || null,
          dueAt: fromLocalInput(due),
        },
      });
      toast.success('Work set.');
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', WORK).queryKey,
      });
      onClose();
    } catch (e) {
      if (isApiError(e) && Object.keys(e.fieldErrors).length > 0)
        setErrors(Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, v[0]])));
      else setErrors({ form: userMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        size="lg"
        title="Set work"
        description="Choose the learners, then a published resource for their grade and subject."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void submit()}>
              Set work
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {errors.form ? (
            <Alert tone="danger" title="The work wasn't set">
              {errors.form}
            </Alert>
          ) : null}
          <Field label="Class" error={errors.group} required>
            <Select
              options={groups.map((g) => ({
                value: g.key,
                label: `${gradeName(reference, g.grade)} ${g.subjectName} (${
                  g.learners.length === 1 ? '1 learner' : `${g.learners.length} learners`
                })`,
              }))}
              placeholder="Choose…"
              value={groupKey || undefined}
              onValueChange={choose}
            />
          </Field>
          {group ? (
            <>
              <fieldset className="flex flex-col">
                <legend className="text-body text-ink mb-1 font-semibold">Learners</legend>
                {group.learners.map((l) => (
                  <Checkbox
                    key={l.id}
                    label={l.name}
                    checked={chosen.has(l.id)}
                    onCheckedChange={(c) =>
                      setChosen((s) => {
                        const next = new Set(s);
                        if (c === true) next.add(l.id);
                        else next.delete(l.id);
                        return next;
                      })
                    }
                  />
                ))}
                {errors.learnerIds ? (
                  <p className="text-body-s text-danger" role="alert">
                    {errors.learnerIds}
                  </p>
                ) : null}
              </fieldset>
              <div className="flex flex-col gap-2">
                <div className="flex items-end gap-2">
                  <Field label="Find a resource" className="flex-1">
                    <Input
                      type="search"
                      value={draft}
                      autoComplete="off"
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setSearch(draft.trim());
                        }
                      }}
                    />
                  </Field>
                  <Button
                    variant="secondary"
                    leadingIcon={<Search aria-hidden="true" />}
                    onClick={() => setSearch(draft.trim())}
                  >
                    Search
                  </Button>
                </div>
                {resources.isPending ? (
                  <Skeleton className="h-24 w-full" />
                ) : resources.isError ? (
                  <ErrorState error={resources.error} onRetry={() => void resources.refetch()} />
                ) : resources.data.data.length === 0 ? (
                  <p className="text-body-s text-ink-3">
                    {search
                      ? 'Nothing published matches that search.'
                      : `Nothing is published for ${gradeName(reference, group.grade)} ${group.subjectName} yet.`}
                  </p>
                ) : (
                  <RadioGroup
                    aria-label="Resource to set"
                    value={resource}
                    onValueChange={setResource}
                    options={resources.data.data.map((r) => ({
                      value: r.id,
                      label: r.title,
                      description: `${RESOURCE_TYPES[r.type].label} · ${r.reference}${
                        r.access === 'Premium' ? ' · needs a plan' : ' · free'
                      }`,
                    }))}
                  />
                )}
                {errors.resourceId ? (
                  <p className="text-body-s text-danger" role="alert">
                    {errors.resourceId}
                  </p>
                ) : null}
              </div>
              <Field label="Due" optionalText="optional" error={errors.dueAt} className="max-w-xs">
                <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
              </Field>
              <Field
                label="Note for learners"
                optionalText="optional"
                hint={`Up to ${MAX_NOTE} characters.`}
                error={errors.note}
              >
                <Textarea
                  rows={3}
                  maxLength={MAX_NOTE}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
