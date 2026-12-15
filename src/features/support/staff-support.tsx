'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { Dialog, DialogContent } from '@/components/ui/dialog';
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
import { Composer, Thread, ticketForm } from './conversation';
import {
  CATEGORIES,
  DESK_STATUS,
  PRIORITIES,
  type Ticket,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from './support';

const DESK = '/api/v1/admin/support-tickets';
const ANY = 'any';
const NOBODY = 'none';

const categoryOptions = (Object.keys(CATEGORIES) as TicketCategory[]).map((c) => ({
  value: c,
  label: CATEGORIES[c],
}));
const priorityOptions = (Object.keys(PRIORITIES) as TicketPriority[]).map((p) => ({
  value: p,
  label: PRIORITIES[p].label,
}));

function useAgents() {
  return useApi().query.useQuery('get', `${DESK}/agents`, undefined, { staleTime: 300_000 });
}

/** Staff Console → Support: the queue, escalated requests first, then by the next target due. */
export function SupportQueue() {
  const api = useApi();
  const agents = useAgents();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ANY);
  const [priority, setPriority] = useState(ANY);
  const [category, setCategory] = useState(ANY);
  const [assignee, setAssignee] = useState(ANY);
  const [escalated, setEscalated] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const queue = api.query.useQuery('get', DESK, {
    params: {
      query: {
        status: status === ANY ? undefined : (status as TicketStatus),
        priority: priority === ANY ? undefined : (priority as TicketPriority),
        category: category === ANY ? undefined : (category as TicketCategory),
        assignee: assignee === ANY ? undefined : assignee,
        escalated: escalated || undefined,
        overdue: overdue || undefined,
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
        title="Support"
        description="Requests for help. Escalated ones come first, then those with the nearest target."
      />
      <form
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
              ...(Object.keys(DESK_STATUS) as TicketStatus[]).map((s) => ({
                value: s,
                label: DESK_STATUS[s].label,
              })),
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
              ...(agents.data ?? []).map((a) => ({ value: a.id, label: a.name })),
            ]}
          />
        </Field>
        <Field label="Priority">
          <Select
            value={priority}
            onValueChange={filter(setPriority)}
            options={[{ value: ANY, label: 'Any priority' }, ...priorityOptions]}
          />
        </Field>
        <Field label="About">
          <Select
            value={category}
            onValueChange={filter(setCategory)}
            options={[{ value: ANY, label: 'Anything' }, ...categoryOptions]}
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
          label="Past a target only"
          checked={overdue}
          onCheckedChange={(on) => filter(setOverdue)(on === true)}
        />
      </div>
      {queue.isPending ? (
        <Skeleton className="h-64 w-full max-w-5xl" />
      ) : queue.isError ? (
        <ErrorState error={queue.error} onRetry={() => void queue.refetch()} />
      ) : queue.data.data.length === 0 ? (
        <EmptyState title="No requests match" />
      ) : (
        <div className="flex max-w-5xl flex-col gap-4">
          <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
            {queue.data.data.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <TextLink href={`/staff/support/${t.id}`} className="text-body font-semibold">
                    {`${t.reference}: ${t.subject}`}
                  </TextLink>
                  <p className="text-body-s text-ink-2">
                    {t.requesterName} · {CATEGORIES[t.category]} ·{' '}
                    {t.assigneeName ? `With ${t.assigneeName}` : 'Not assigned'} · Last activity{' '}
                    {formatDateTime(t.lastActivityAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {t.escalated ? <Badge tone="danger">Escalated</Badge> : null}
                  {t.responseOverdue ? (
                    <Badge tone="danger">Reply overdue</Badge>
                  ) : t.resolutionOverdue ? (
                    <Badge tone="warning">Resolution overdue</Badge>
                  ) : null}
                  <Badge tone={PRIORITIES[t.priority].tone}>{PRIORITIES[t.priority].label}</Badge>
                  <StatusPill tone={DESK_STATUS[t.status].tone}>
                    {DESK_STATUS[t.status].label}
                  </StatusPill>
                </div>
              </li>
            ))}
          </ul>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="requests"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** Staff Console → one request: the conversation with internal notes, and working it. */
export function SupportTicketPage({ id }: { id: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const options = { params: { path: { id } } };
  const ticket = api.query.useQuery('get', `${DESK}/{id}`, options);
  const [kind, setKind] = useState<'reply' | 'note'>('reply');

  if (ticket.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (ticket.isError)
    return <ErrorState error={ticket.error} onRetry={() => void ticket.refetch()} />;
  const t = ticket.data;
  const closed = t.status === 'Closed';
  const internal = kind === 'note' || closed;

  async function saved(next: Ticket) {
    queryClient.setQueryData(api.query.queryOptions('get', `${DESK}/{id}`, options).queryKey, next);
    await queryClient.invalidateQueries({ queryKey: ['get', DESK] });
  }

  async function send(body: string, files: readonly File[]) {
    const { data } = await api.fetch.POST(`${DESK}/{id}/messages`, {
      ...options,
      body: {} as never,
      bodySerializer: () => ticketForm({ body, internal: String(internal) }, files),
    });
    toast.success(internal ? 'Note added.' : 'Reply sent.');
    await saved(data!);
  }

  return (
    <>
      <PageHeader
        title={t.subject}
        description={`${t.reference} · Sent ${formatDateTime(t.createdAt)}`}
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: 'Support', href: '/staff/support' }, { label: t.reference }]}
          />
        }
      />
      <div className="grid max-w-6xl gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {t.escalated ? (
            <Alert
              tone="warning"
              title={`Escalated${t.escalatedAt ? ` ${formatDateTime(t.escalatedAt)}` : ''}`}
            >
              {t.escalationReason}
            </Alert>
          ) : null}
          <Thread
            messages={t.messages}
            load={async (a) => {
              const { data } = await api.fetch.GET(`${DESK}/{id}/attachments/{attachmentId}`, {
                params: { path: { id, attachmentId: a.id } },
                parseAs: 'blob',
              });
              return data as unknown as Blob;
            }}
          />
          <Card>
            <CardBody>
              <Composer
                label={internal ? 'Internal note' : 'Reply'}
                hint={
                  internal
                    ? 'Only staff see this.'
                    : `${t.requester.name} sees this and is told about it.`
                }
                submitLabel={internal ? 'Add note' : 'Send reply'}
                send={send}
              >
                {closed ? (
                  <Alert tone="info">This request is closed, so only notes can be added.</Alert>
                ) : (
                  <RadioGroup
                    aria-label="What to write"
                    value={kind}
                    onValueChange={(v) => setKind(v as 'reply' | 'note')}
                    options={[
                      { value: 'reply', label: 'Reply to the requester' },
                      { value: 'note', label: 'Internal note, for staff only' },
                    ]}
                  />
                )}
              </Composer>
            </CardBody>
          </Card>
        </div>
        <TicketPanel ticket={t} onSaved={saved} />
      </div>
    </>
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

/** Who asked, the targets, and the controls to assign, sort, escalate and resolve. */
function TicketPanel({
  ticket: t,
  onSaved,
}: {
  ticket: Ticket;
  onSaved: (t: Ticket) => Promise<void>;
}) {
  const api = useApi();
  const agents = useAgents();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const path = { params: { path: { id: t.id } } };
  const closed = t.status === 'Closed';
  const finished = closed || t.status === 'Resolved';

  async function run(action: () => Promise<{ data?: Ticket }>, done: string): Promise<boolean> {
    setBusy(true);
    try {
      const { data } = await action();
      toast.success(done);
      await onSaved(data!);
      return true;
    } catch (e) {
      toast.error(userMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const agentOptions = (agents.data ?? []).map((a) => ({ value: a.id, label: a.name }));
  // Someone who has since left the help desk may still hold it; keep them shown.
  if (t.assigneeUserId && !agentOptions.some((a) => a.value === t.assigneeUserId))
    agentOptions.unshift({ value: t.assigneeUserId, label: t.assigneeName ?? 'Former colleague' });

  const triage = (category: TicketCategory, priority: TicketPriority) =>
    run(
      () => api.fetch.PUT(`${DESK}/{id}/triage`, { ...path, body: { category, priority } }),
      'Updated.'
    );

  return (
    <aside aria-label="Request details">
      <Card>
        <CardHeader
          title="Request"
          action={
            <StatusPill tone={DESK_STATUS[t.status].tone}>{DESK_STATUS[t.status].label}</StatusPill>
          }
        />
        <CardBody className="flex flex-col gap-4">
          <dl className="flex flex-col gap-3">
            <Fact label="From">
              {can(session, 'users.view') ? (
                <TextLink href={`/staff/users/${t.requester.id}`}>{t.requester.name}</TextLink>
              ) : (
                t.requester.name
              )}
              <br />
              {t.requester.email}
            </Fact>
            {t.pagePath ? (
              <Fact label="Page they were on">
                <span className="font-mono">{t.pagePath}</span>
              </Fact>
            ) : null}
            <Fact label="First reply">
              {t.firstRespondedAt
                ? `Sent ${formatDateTime(t.firstRespondedAt)}`
                : `Due ${formatDateTime(t.firstResponseDue)}`}
              {t.responseOverdue ? (
                <strong className="text-danger block">Past its target</strong>
              ) : null}
            </Fact>
            <Fact label="Resolution">
              {t.resolvedAt
                ? `Resolved ${formatDateTime(t.resolvedAt)}`
                : `Due ${formatDateTime(t.resolveDue)}`}
              {t.resolutionOverdue ? (
                <strong className="text-danger block">Past its target</strong>
              ) : null}
            </Fact>
            {t.rating ? (
              <Fact label="Their rating">
                {Number(t.rating)} out of 5{t.ratingComment ? `: “${t.ratingComment}”` : ''}
              </Fact>
            ) : null}
          </dl>
          <Field label="Assigned to">
            <Select
              value={t.assigneeUserId ?? NOBODY}
              disabled={busy || closed}
              onValueChange={(v) =>
                void run(
                  () =>
                    api.fetch.POST(`${DESK}/{id}/assign`, {
                      ...path,
                      body: { assigneeUserId: v === NOBODY ? null : v },
                    }),
                  v === NOBODY ? 'No longer assigned.' : 'Assigned.'
                )
              }
              options={[{ value: NOBODY, label: 'Nobody yet' }, ...agentOptions]}
            />
          </Field>
          <Field label="Priority" hint="Changing it moves the targets.">
            <Select
              value={t.priority}
              disabled={busy || closed}
              onValueChange={(v) => void triage(t.category, v as TicketPriority)}
              options={priorityOptions}
            />
          </Field>
          <Field label="About">
            <Select
              value={t.category}
              disabled={busy || closed}
              onValueChange={(v) => void triage(v as TicketCategory, t.priority)}
              options={categoryOptions}
            />
          </Field>
          <div className="flex flex-wrap gap-3">
            {finished ? null : (
              <Button
                disabled={busy}
                onClick={() =>
                  void run(
                    () => api.fetch.POST(`${DESK}/{id}/resolve`, path),
                    'Resolved. The requester is being told.'
                  )
                }
              >
                Mark resolved
              </Button>
            )}
            {t.status === 'Resolved' ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void run(() => api.fetch.POST(`${DESK}/{id}/reopen`, path), 'Reopened.')
                }
              >
                Reopen
              </Button>
            ) : null}
            {finished || t.escalated ? null : (
              <Escalate
                busy={busy}
                onEscalate={(reason) =>
                  run(
                    () => api.fetch.POST(`${DESK}/{id}/escalate`, { ...path, body: { reason } }),
                    'Escalated. The admins are being told.'
                  )
                }
              />
            )}
          </div>
        </CardBody>
      </Card>
    </aside>
  );
}

function Escalate({
  busy,
  onEscalate,
}: {
  busy: boolean;
  onEscalate: (reason: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="neutral" disabled={busy} onClick={() => setOpen(true)}>
        Escalate
      </Button>
      <DialogContent
        title="Escalate to the admins"
        footer={
          <>
            <Button variant="neutral" disabled={busy} onClick={() => setOpen(false)}>
              Not now
            </Button>
            <Button
              loading={busy}
              disabled={!reason.trim()}
              onClick={() =>
                void onEscalate(reason.trim()).then((done) => {
                  if (done) setOpen(false);
                })
              }
            >
              Send to the admins
            </Button>
          </>
        }
      >
        <Field label="Why does it need them?" hint="Only staff see this." required>
          <Textarea
            rows={4}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
