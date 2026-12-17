'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import {
  Alert,
  Badge,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';
import {
  CONCERN_STATUS,
  OUTCOMES,
  RECORD_KINDS,
  SEVERITIES,
  SUBJECTS,
  type Concern,
  type ConcernOutcome,
  type ConcernSeverity,
  type ConcernStatus,
  type ConcernSubject,
  type ConcernSummary,
} from './safeguarding';
import { RestrictButton, TakeDownButton, WriteAndDo } from './staff-actions';
import { RestrictionRows } from './staff-restrictions';

const DESK = '/api/v1/admin/concerns';
const ANY = 'any';
const NOBODY = 'none';

type Saved = (concern: Concern) => Promise<void>;

const keys = <T extends string>(record: Record<T, unknown>) => Object.keys(record) as T[];

function useHandlers() {
  return useApi().query.useQuery('get', `${DESK}/handlers`, undefined, { staleTime: 300_000 });
}

function Rows({ concerns, label }: { concerns: readonly ConcernSummary[]; label: string }) {
  return (
    <ul aria-label={label} className="divide-line flex flex-col divide-y">
      {concerns.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex min-w-0 flex-col gap-1">
            <TextLink href={`/staff/concerns/${c.id}`} className="text-body font-semibold">
              {`${c.reference}: ${c.about ?? SUBJECTS[c.subject]}`}
            </TextLink>
            <p className="text-body-s text-ink-2">
              {SUBJECTS[c.subject]} · Raised {formatDateTime(c.raisedAt)} ·{' '}
              {c.assigneeName
                ? `With ${c.assigneeName}`
                : `Take on by ${formatDateTime(c.pickUpDue)}`}
              {c.outcome ? ` · ${OUTCOMES[c.outcome].label}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {c.escalated ? <Badge tone="danger">Escalated</Badge> : null}
            {c.overdue ? <Badge tone="danger">Overdue</Badge> : null}
            <Badge tone={SEVERITIES[c.severity].tone}>{SEVERITIES[c.severity].label}</Badge>
            <StatusPill tone={CONCERN_STATUS[c.status].tone}>
              {CONCERN_STATUS[c.status].label}
            </StatusPill>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Staff Console → Concerns: open ones first, urgent and escalated on top. `?about=` narrows to one person. */
export function ConcernsQueue() {
  const api = useApi();
  const about = useSearchParams().get('about') ?? undefined;
  const handlers = useHandlers();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ANY);
  const [severity, setSeverity] = useState(ANY);
  const [subject, setSubject] = useState(ANY);
  const [assignee, setAssignee] = useState(ANY);
  const [escalated, setEscalated] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const queue = api.query.useQuery('get', DESK, {
    params: {
      query: {
        status: status === ANY ? undefined : (status as ConcernStatus),
        severity: severity === ANY ? undefined : (severity as ConcernSeverity),
        subject: subject === ANY ? undefined : (subject as ConcernSubject),
        assignee: assignee === ANY ? undefined : assignee,
        escalated: escalated || undefined,
        overdue: overdue || undefined,
        about,
        search: search || undefined,
        page,
      },
    },
  });
  const pagination = queue.data?.meta.pagination;

  /** Any new filter starts again from the first page. */
  const filter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  return (
    <>
      <PageHeader
        title="Concerns"
        description="What people have told us worries them. Open ones come first, urgent and escalated on top."
      />
      {about ? (
        <Alert tone="info" className="mb-4 max-w-5xl">
          Showing concerns about one person. <TextLink href="/staff/concerns">Show all</TextLink>
        </Alert>
      ) : null}
      <form
        role="search"
        className="mb-4 flex max-w-5xl flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          filter(setSearch)(draft.trim());
        }}
      >
        <Field label="Search" className="min-w-64 flex-1">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} />
        </Field>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <div className="mb-2 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Status">
          <Select
            value={status}
            onValueChange={filter(setStatus)}
            options={[
              { value: ANY, label: 'Any status' },
              ...keys(CONCERN_STATUS).map((s) => ({ value: s, label: CONCERN_STATUS[s].label })),
            ]}
          />
        </Field>
        <Field label="Severity">
          <Select
            value={severity}
            onValueChange={filter(setSeverity)}
            options={[
              { value: ANY, label: 'Any severity' },
              ...keys(SEVERITIES).map((s) => ({ value: s, label: SEVERITIES[s].label })),
            ]}
          />
        </Field>
        <Field label="About">
          <Select
            value={subject}
            onValueChange={filter(setSubject)}
            options={[
              { value: ANY, label: 'Anything' },
              ...keys(SUBJECTS).map((s) => ({ value: s, label: SUBJECTS[s] })),
            ]}
          />
        </Field>
        <Field label="Assigned to">
          <Select
            value={assignee}
            onValueChange={filter(setAssignee)}
            options={[
              { value: ANY, label: 'Anyone' },
              { value: 'me', label: 'Me' },
              { value: NOBODY, label: 'Nobody yet' },
              ...(handlers.data ?? []).map((h) => ({ value: h.id, label: h.name })),
            ]}
          />
        </Field>
      </div>
      <div className="mb-4 flex flex-wrap gap-x-6">
        <Checkbox
          label="Escalated only"
          checked={escalated}
          onCheckedChange={(on) => filter(setEscalated)(on === true)}
        />
        <Checkbox
          label="Overdue only"
          checked={overdue}
          onCheckedChange={(on) => filter(setOverdue)(on === true)}
        />
      </div>
      {queue.isPending ? (
        <Skeleton className="h-64 w-full max-w-5xl" />
      ) : queue.isError ? (
        <ErrorState error={queue.error} onRetry={() => void queue.refetch()} />
      ) : queue.data.data.length === 0 ? (
        <EmptyState title="No concerns match" />
      ) : (
        <div className="flex max-w-5xl flex-col gap-4">
          <div className="border-line bg-paper rounded-lg border">
            <Rows concerns={queue.data.data} label="Concerns" />
          </div>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="concerns"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** Staff Console → one concern: what was said, the record of what was done, and working it. */
export function ConcernPage({ id }: { id: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const options = { params: { path: { id } } };
  const concern = api.query.useQuery('get', `${DESK}/{id}`, options);

  if (concern.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (concern.isError)
    return <ErrorState error={concern.error} onRetry={() => void concern.refetch()} />;
  const c = concern.data;
  const refetch = () => concern.refetch();

  async function saved(next: Concern) {
    queryClient.setQueryData(api.query.queryOptions('get', `${DESK}/{id}`, options).queryKey, next);
    await queryClient.invalidateQueries({ queryKey: ['get', DESK] });
  }

  return (
    <>
      <PageHeader
        title={c.person?.name ?? SUBJECTS[c.subject]}
        description={`${c.reference} · ${SUBJECTS[c.subject]} · Raised ${formatDateTime(c.raisedAt)}`}
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: 'Concerns', href: '/staff/concerns' }, { label: c.reference }]}
          />
        }
      />
      <div className="grid max-w-6xl gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {c.escalatedAt && c.status !== 'Closed' ? (
            <Alert tone="warning">Escalated to the admins {formatDateTime(c.escalatedAt)}.</Alert>
          ) : null}
          <Card>
            <CardHeader title="What was reported" description={`By ${c.raisedBy.name}`} />
            <CardBody className="flex flex-col gap-4">
              {c.excerpt ? (
                <blockquote className="border-line-strong text-body text-ink-2 border-l-2 pl-4 break-words whitespace-pre-line">
                  {c.excerpt}
                </blockquote>
              ) : null}
              <p className="text-body text-ink break-words whitespace-pre-line">{c.description}</p>
              <SubjectLink concern={c} />
            </CardBody>
          </Card>
          <RecordCard concern={c} onSaved={saved} />
          {c.restrictions.length > 0 ? (
            <Card>
              <CardHeader title="Restrictions on this person" />
              <RestrictionRows restrictions={c.restrictions} named={false} onChanged={refetch} />
            </Card>
          ) : null}
          {c.others.length > 0 ? (
            <Card>
              <CardHeader title="Other concerns about this person" />
              <Rows concerns={c.others} label="Other concerns about this person" />
            </Card>
          ) : null}
        </div>
        <ConcernPanel concern={c} onSaved={saved} onChanged={refetch} />
      </div>
    </>
  );
}

/** Where staff can see what it is about, when there is such a page and they may open it. */
function SubjectLink({ concern: c }: { concern: Concern }) {
  const { session } = useSession();
  if (c.subject === 'Resource' && can(session, 'content.manage'))
    return (
      <p className="text-body-s">
        <TextLink href={`/staff/content/${c.subjectId}`}>Open the resource</TextLink>
      </p>
    );
  if (c.subject === 'Class' && can(session, 'safeguarding.incidents'))
    return (
      <p className="text-body-s">
        <TextLink href={`/staff/classes/incidents/${c.subjectId}`}>
          Class record: who was booked, and who joined
        </TextLink>
      </p>
    );
  return null;
}

/** Everything done about the concern, and adding a note. */
function RecordCard({ concern: c, onSaved }: { concern: Concern; onSaved: Saved }) {
  const api = useApi();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${DESK}/{id}/notes`, {
        params: { path: { id: c.id } },
        body: { text: text.trim() },
      });
      setText('');
      toast.success('Note added.');
      await onSaved(data!);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Record" description="Only staff who handle safeguarding see this." />
      <CardBody className="flex flex-col gap-5">
        {c.records.length === 0 ? (
          <p className="text-body-s text-ink-2">Nothing yet.</p>
        ) : (
          <ol aria-label="Record" className="flex flex-col gap-4">
            {c.records.map((r) => (
              <li key={r.id} className="border-line flex flex-col gap-1 border-l-2 pl-4">
                <p className="text-body-s text-ink-2">
                  <span className="text-ink font-semibold">{RECORD_KINDS[r.kind]}</span> ·{' '}
                  {r.by ?? 'Automatic'} · {formatDateTime(r.at)}
                </p>
                <p className="text-body text-ink break-words whitespace-pre-line">{r.text}</p>
              </li>
            ))}
          </ol>
        )}
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Field label="Add a note" hint="Notes can’t be changed or removed later.">
            <Textarea
              rows={4}
              maxLength={4000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <div>
            <Button type="submit" variant="secondary" loading={busy} disabled={!text.trim()}>
              Add note
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className="text-body-s text-ink break-words">{children}</dd>
    </div>
  );
}

/** Who is involved, and the controls: take on, judge, restrict, take down, escalate and close. */
function ConcernPanel({
  concern: c,
  onSaved,
  onChanged,
}: {
  concern: Concern;
  onSaved: Saved;
  onChanged: () => Promise<unknown>;
}) {
  const api = useApi();
  const handlers = useHandlers();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const path = { params: { path: { id: c.id } } };
  const closed = c.status === 'Closed';
  const me = session?.user.id;

  async function assign(assigneeUserId: string) {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${DESK}/{id}/assign`, {
        ...path,
        body: { assigneeUserId },
      });
      toast.success(assigneeUserId === me ? 'It’s yours now.' : 'Assigned. They are being told.');
      await onSaved(data!);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const options = (handlers.data ?? []).map((h) => ({ value: h.id, label: h.name }));
  const canTake = !closed && c.assigneeUserId !== me && options.some((o) => o.value === me);
  // Someone who has since left may still hold it; keep them shown.
  if (c.assigneeUserId && !options.some((o) => o.value === c.assigneeUserId))
    options.unshift({ value: c.assigneeUserId, label: c.assigneeName ?? 'Former colleague' });

  const person = (p: { id: string; name: string; email: string }) => (
    <>
      {can(session, 'users.view') ? (
        <TextLink href={`/staff/users/${p.id}`}>{p.name}</TextLink>
      ) : (
        p.name
      )}
      <br />
      {p.email}
    </>
  );

  return (
    <aside aria-label="Concern details">
      <Card>
        <CardHeader
          title="Concern"
          action={
            <StatusPill tone={CONCERN_STATUS[c.status].tone}>
              {CONCERN_STATUS[c.status].label}
            </StatusPill>
          }
        />
        <CardBody className="flex flex-col gap-4">
          <dl className="flex flex-col gap-3">
            {c.person ? <Fact label="About">{person(c.person)}</Fact> : null}
            <Fact label="Raised by">{person(c.raisedBy)}</Fact>
            <Fact label="Taken on">
              {c.pickedUpAt ? formatDateTime(c.pickedUpAt) : `Due ${formatDateTime(c.pickUpDue)}`}
              {c.overdue ? <strong className="text-danger block">Overdue</strong> : null}
            </Fact>
            {c.outcome && c.closedAt ? (
              <Fact label="Outcome">
                {OUTCOMES[c.outcome].label}, {formatDateTime(c.closedAt)}
              </Fact>
            ) : null}
          </dl>
          <Field label="Assigned to">
            <Select
              value={c.assigneeUserId ?? ''}
              placeholder="Nobody yet"
              disabled={busy || closed}
              onValueChange={(v) => void assign(v)}
              options={options}
            />
          </Field>
          <div className="flex flex-wrap gap-3">
            {canTake && me ? (
              <Button disabled={busy} onClick={() => void assign(me)}>
                Take this on
              </Button>
            ) : null}
            {closed ? (
              <WriteAndDo
                label="Reopen"
                title="Reopen this concern"
                field="Why is it being reopened?"
                hint="Goes on the record."
                confirm="Reopen concern"
                done="Reopened."
                act={async (reason) => {
                  const { data } = await api.fetch.POST(`${DESK}/{id}/reopen`, {
                    ...path,
                    body: { reason },
                  });
                  await onSaved(data!);
                }}
              />
            ) : (
              <>
                <SeverityButton concern={c} onSaved={onSaved} />
                {c.person && can(session, 'safeguarding.restrict') ? (
                  <RestrictButton person={c.person} concernId={c.id} onDone={onChanged} />
                ) : null}
                {c.subject === 'Resource' && c.subjectId && can(session, 'content.takedown') ? (
                  <TakeDownButton resourceId={c.subjectId} concernId={c.id} onDone={onChanged} />
                ) : null}
                <WriteAndDo
                  label="Escalate"
                  title="Bring this to the admins"
                  field="Why does it need them?"
                  hint="Goes on the record."
                  confirm="Tell the admins"
                  done="Escalated. The admins are being told."
                  act={async (reason) => {
                    const { data } = await api.fetch.POST(`${DESK}/{id}/escalate`, {
                      ...path,
                      body: { reason },
                    });
                    await onSaved(data!);
                  }}
                />
                <CloseButton concern={c} onSaved={onSaved} />
              </>
            )}
          </div>
        </CardBody>
      </Card>
    </aside>
  );
}

function SeverityButton({ concern: c, onSaved }: { concern: Concern; onSaved: Saved }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [severity, setSeverity] = useState<ConcernSeverity>(c.severity);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  function show() {
    setSeverity(c.severity);
    setReason('');
    setOpen(true);
  }

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(`${DESK}/{id}/severity`, {
        params: { path: { id: c.id } },
        body: { severity, reason: reason.trim() || null },
      });
      toast.success('Severity changed.');
      setOpen(false);
      await onSaved(data!);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button variant="neutral" onClick={show}>
        {`Severity: ${SEVERITIES[c.severity].label}`}
      </Button>
      <DialogContent
        title="How serious is it?"
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} disabled={severity === c.severity} onClick={() => void save()}>
              Save severity
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <RadioGroup
            aria-label="Severity"
            value={severity}
            onValueChange={(v) => setSeverity(v as ConcernSeverity)}
            options={[
              { value: 'Normal', label: 'Normal', description: 'Take on within a working day.' },
              { value: 'High', label: 'High', description: 'Take on within 4 working hours.' },
              {
                value: 'Urgent',
                label: 'Urgent',
                description: 'Someone may be in danger. The admins are told at once.',
              },
            ]}
          />
          <Field label="Why?" optionalText="optional" hint="Goes on the record.">
            <Textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CloseButton({ concern: c, onSaved }: { concern: Concern; onSaved: Saved }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState('');
  const [finding, setFinding] = useState('');
  const [busy, setBusy] = useState(false);

  async function close() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${DESK}/{id}/close`, {
        params: { path: { id: c.id } },
        body: { outcome: outcome as ConcernOutcome, finding: finding.trim() },
      });
      toast.success('Closed.');
      setOpen(false);
      await onSaved(data!);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button variant="neutral" onClick={() => setOpen(true)}>
        Close concern
      </Button>
      <DialogContent
        title="How did it end?"
        description={`${c.raisedBy.name} is told that it is closed, not what you found.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              loading={busy}
              disabled={!outcome || !finding.trim()}
              onClick={() => void close()}
            >
              Close it
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <RadioGroup
            aria-label="Outcome"
            value={outcome}
            onValueChange={setOutcome}
            options={keys(OUTCOMES).map((o) => ({ value: o, ...OUTCOMES[o] }))}
          />
          <Field label="What you found and did" hint="Goes on the record." required>
            <Textarea
              rows={5}
              maxLength={2000}
              value={finding}
              onChange={(e) => setFinding(e.target.value)}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
