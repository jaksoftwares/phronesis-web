'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate, formatDateTime } from '@/lib/format';
import { ReportConcern } from './report-concern';
import { RESTRICTIONS, SUBJECTS, until } from './safeguarding';

const CONCERNS = '/api/v1/me/concerns';
const BLOCKED = '/api/v1/me/blocked-teachers';

/** Your account → Safety: concerns the person raised, and teachers blocked for them or their learners. */
export function MySafety() {
  const api = useApi();
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', CONCERNS, { params: { query: { page } } });
  const pagination = list.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Safety"
        description="Tell us about anything that worries you, and follow what you have told us."
        actions={<ReportConcern subject="Other" variant="primary" size="md" />}
      />
      <div className="flex max-w-3xl flex-col gap-6">
        {list.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.data.length === 0 ? (
          <EmptyState title="You haven’t raised any concerns">
            You can also report a class, a resource or a question from its own page.
          </EmptyState>
        ) : (
          <>
            <ul
              aria-label="Your concerns"
              className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border"
            >
              {list.data.data.map((c) => (
                <li key={c.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-body text-ink font-semibold">
                      {c.reference}: {SUBJECTS[c.subject]}
                    </p>
                    <StatusPill tone={c.closed ? 'neutral' : 'info'}>
                      {c.closed ? 'Closed' : 'Staff are looking into it'}
                    </StatusPill>
                  </div>
                  <p className="text-body text-ink break-words whitespace-pre-line">
                    {c.description}
                  </p>
                  <p className="text-body-s text-ink-2">
                    Raised {formatDateTime(c.raisedAt)}
                    {c.closedAt ? ` · Closed ${formatDateTime(c.closedAt)}` : ''}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-body-s text-ink-2">
              To protect everyone involved, we can’t share what staff find.
            </p>
            {pagination && Number(pagination.totalPages) > 1 ? (
              <Pagination
                page={Number(pagination.page)}
                totalPages={Number(pagination.totalPages)}
                totalItems={Number(pagination.totalItems)}
                onPageChange={setPage}
                itemLabel="concerns"
              />
            ) : null}
          </>
        )}
        <BlockedTeachers />
      </div>
    </>
  );
}

type Blocked = { id: string; teacherName: string; learnerName: string };

/** Shown only when there are any; teachers are blocked from their classes. */
function BlockedTeachers() {
  const api = useApi();
  const blocked = api.query.useQuery('get', BLOCKED);
  const [undoing, setUndoing] = useState<Blocked | null>(null);

  if (blocked.isError)
    return <ErrorState error={blocked.error} onRetry={() => void blocked.refetch()} />;
  if (!blocked.data?.length) return null;

  return (
    <Card>
      <CardHeader
        title="Blocked teachers"
        description="No new classes can be booked with them. They aren’t told."
      />
      <CardBody>
        <ul className="divide-line flex flex-col divide-y">
          {blocked.data.map((b) => (
            <li
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex flex-col gap-1">
                <p className="text-body text-ink font-semibold">{b.teacherName}</p>
                <p className="text-body-s text-ink-2">
                  For {b.learnerName}, since {formatDate(b.blockedAt)}
                  {b.canRemove ? '' : '. Only whoever blocked them can undo this.'}
                </p>
              </div>
              {b.canRemove ? (
                <Button
                  variant="neutral"
                  size="sm"
                  onClick={() => setUndoing(b)}
                  aria-label={`Unblock ${b.teacherName} for ${b.learnerName}`}
                >
                  Unblock
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </CardBody>
      {undoing ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setUndoing(null)}
          title={`Unblock ${undoing.teacherName}?`}
          description={`Classes with them can be booked for ${undoing.learnerName} again.`}
          confirmLabel="Unblock"
          onConfirm={async () => {
            try {
              await api.fetch.DELETE(`${BLOCKED}/{id}`, { params: { path: { id: undoing.id } } });
              toast.success(`${undoing.teacherName} is no longer blocked.`);
              await blocked.refetch();
            } catch (e) {
              toast.error(userMessage(e));
              throw e;
            }
          }}
        />
      ) : null}
    </Card>
  );
}

/** Stops new classes with a teacher, for the learner or for one linked to the guardian. */
export function BlockTeacherButton({
  teacher,
  area,
}: {
  teacher: { userId: string; name: string };
  area: 'learn' | 'family';
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const family = area === 'family';
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const linked = api.query.useQuery(
    'get',
    '/api/v1/me/linked-learners',
    {},
    { enabled: family && open }
  );
  const learners = (linked.data ?? []).filter((l) => l.status === 'Active' && l.learnerId);
  const learnerId = chosen ?? (learners.length === 1 ? learners[0]!.learnerId : null);

  async function block() {
    setBusy(true);
    try {
      await api.fetch.POST(BLOCKED, {
        body: { teacherUserId: teacher.userId, learnerId: family ? learnerId : null },
      });
      toast.success(`${teacher.name} is blocked.`);
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['get', BLOCKED] });
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button
        variant="tertiary"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={`Block ${teacher.name}`}
      >
        Block this teacher
      </Button>
      <DialogContent
        title={`Block ${teacher.name}?`}
        description="No new classes can be booked with them, and they aren’t told. Classes already confirmed stay, so cancel those yourself if you need to. You can undo this under Safety in your account."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              loading={busy}
              disabled={family && !learnerId}
              onClick={() => void block()}
            >
              Block teacher
            </Button>
          </>
        }
      >
        {family ? (
          linked.isError ? (
            <ErrorState error={linked.error} onRetry={() => void linked.refetch()} />
          ) : (
            <Field label="For which learner?" required>
              <Select
                value={learnerId ?? undefined}
                placeholder="Choose a learner"
                onValueChange={setChosen}
                options={learners.map((l) => ({ value: l.learnerId!, label: l.name ?? 'Learner' }))}
              />
            </Field>
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

const RESTRICTED = '/api/v1/me/restrictions';

/** Your account → Restrictions: what the person can't do for now, why, and until when. */
export function MyRestrictions() {
  const restrictions = useApi().query.useQuery('get', RESTRICTED);

  return (
    <>
      <PageHeader
        title="Restrictions"
        description="What you can’t do on Phronesis for now, and why."
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: 'Your account', href: '/account' }, { label: 'Restrictions' }]}
          />
        }
      />
      {restrictions.isPending ? (
        <Skeleton className="h-40 w-full max-w-3xl" />
      ) : restrictions.isError ? (
        <ErrorState error={restrictions.error} onRetry={() => void restrictions.refetch()} />
      ) : restrictions.data.length === 0 ? (
        <EmptyState title="Nothing is restricted">
          You can use everything in your account.
        </EmptyState>
      ) : (
        <ul className="flex max-w-3xl flex-col gap-4">
          {restrictions.data.map((r) => (
            <li key={r.kind}>
              <Card>
                <CardHeader
                  title={`You can’t ${RESTRICTIONS[r.kind].cannot}`}
                  description={`Since ${formatDateTime(r.startsAt)} · ${until(r.endsAt)}`}
                />
                <CardBody>
                  <p className="text-body text-ink break-words whitespace-pre-line">{r.reason}</p>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** On the account page, only while something is restricted. */
export function RestrictionsNotice() {
  const restrictions = useApi().query.useQuery('get', RESTRICTED);
  if (!restrictions.data?.length) return null;
  return (
    <Alert tone="warning" title="Part of your account is restricted" className="max-w-2xl">
      For now you can’t {restrictions.data.map((r) => RESTRICTIONS[r.kind].cannot).join(', or ')}.{' '}
      <TextLink href="/account/restrictions">See why</TextLink>
    </Alert>
  );
}
