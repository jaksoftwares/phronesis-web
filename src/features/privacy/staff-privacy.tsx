'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate, formatDateTime } from '@/lib/format';
import { usePermission, useSession } from '@/lib/session/session-provider';
import {
  REQUEST_KINDS,
  requestStatus,
  underWay,
  type DataRequestDetail,
  type DataRequestKind,
} from './privacy';

const DESK = '/api/v1/admin/data-requests';
const WAITING = 'waiting';
const ALL = 'all';

/** Staff Console → Data requests: account deletions to decide on, and everything asked for before. */
export function DataRequests() {
  const [show, setShow] = useState<string>(WAITING);
  const [page, setPage] = useState(1);
  const list = useApi().query.useQuery('get', DESK, {
    params: {
      query: {
        status: show === WAITING ? 'Requested' : undefined,
        kind: show === WAITING || show === ALL ? undefined : (show as DataRequestKind),
        page,
      },
    },
  });
  const pagination = list.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Data requests"
        description="People asking for their account to be deleted wait here for your decision. Copies of data are made without you, and are listed for the record."
      />
      <div className="mb-6 max-w-xs">
        <Field label="Show">
          <Select
            value={show}
            onValueChange={(v) => {
              setShow(v);
              setPage(1);
            }}
            options={[
              { value: WAITING, label: 'Waiting for a decision' },
              { value: 'Deletion', label: 'All deletions' },
              { value: 'Copy', label: 'All copies' },
              { value: ALL, label: 'Everything' },
            ]}
          />
        </Field>
      </div>
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-5xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title={show === WAITING ? 'Nothing is waiting' : 'No requests yet'} />
      ) : (
        <div className="flex max-w-5xl flex-col gap-4">
          <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
            {list.data.data.map((r) => {
              const status = requestStatus(r);
              return (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <TextLink href={`/staff/privacy/${r.id}`} className="text-body font-semibold">
                      {`${REQUEST_KINDS[r.kind]}: ${r.personName}`}
                    </TextLink>
                    <p className="text-body-s text-ink-2">
                      Asked {formatDateTime(r.requestedAt)}
                      {r.requestedBy === r.userId ? '' : ` by ${r.requestedByName}`}
                      {r.decideBy ? ` · Answer by ${formatDate(r.decideBy)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {r.overdue ? <Badge tone="danger">Overdue</Badge> : null}
                    <StatusPill tone={status.tone}>{status.label}</StatusPill>
                  </div>
                </li>
              );
            })}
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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-body-s text-ink-3 font-semibold">{label}</dt>
      <dd className="text-body text-ink min-w-0 break-words whitespace-pre-line">{children}</dd>
    </>
  );
}

/** Staff Console → one request: what must be settled first, and approving or refusing a deletion. */
export function DataRequestPage({ id }: { id: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const opensUsers = usePermission('users.view');
  const { session } = useSession();
  const options = { params: { path: { id } } };
  const detail = api.query.useQuery('get', `${DESK}/{id}`, options, {
    refetchInterval: (query) =>
      query.state.data && underWay(query.state.data.request) ? 5000 : false,
  });

  if (detail.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;
  if (detail.isError)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const d = detail.data;
  const r = d.request;
  const status = requestStatus(r);
  const waiting = r.kind === 'Deletion' && r.status === 'Requested';
  const own = r.userId === session?.user.id || r.requestedBy === session?.user.id;

  async function saved(next: DataRequestDetail) {
    queryClient.setQueryData(api.query.queryOptions('get', `${DESK}/{id}`, options).queryKey, next);
    await queryClient.invalidateQueries({ queryKey: ['get', DESK] });
  }

  return (
    <>
      <PageHeader
        title={`${REQUEST_KINDS[r.kind]}: ${r.personName}`}
        description={`Asked ${formatDateTime(r.requestedAt)}`}
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: 'Data requests', href: '/staff/privacy' }, { label: r.personName }]}
          />
        }
        actions={<StatusPill tone={status.tone}>{status.label}</StatusPill>}
      />
      <div className="flex max-w-3xl flex-col gap-6">
        {r.problem ? (
          <Alert tone="danger" title="It couldn’t be carried out">
            {r.problem}
          </Alert>
        ) : null}
        <Card>
          <CardHeader title="Request" />
          <CardBody>
            <dl className="grid gap-4 sm:grid-cols-[11rem_1fr]">
              <Row label="Person">
                {opensUsers ? (
                  <TextLink href={`/staff/users/${r.userId}`}>{r.personName}</TextLink>
                ) : (
                  r.personName
                )}
                {d.personEmail ? ` (${d.personEmail})` : ''}
              </Row>
              {r.requestedBy === r.userId ? null : (
                <Row label="Asked by">{r.requestedByName}, their guardian</Row>
              )}
              {d.reason ? <Row label="Their reason">{d.reason}</Row> : null}
              {r.decideBy ? <Row label="Answer by">{formatDate(r.decideBy)}</Row> : null}
              {r.decidedByName && r.decidedAt ? (
                <Row label="Decided">
                  {r.decidedByName}, {formatDateTime(r.decidedAt)}
                </Row>
              ) : null}
              {d.guardianAgreement ? (
                <Row label="Guardian’s agreement">{d.guardianAgreement}</Row>
              ) : null}
              {d.refusalReason ? <Row label="Why it was refused">{d.refusalReason}</Row> : null}
              {r.finishedAt ? <Row label="Finished">{formatDateTime(r.finishedAt)}</Row> : null}
            </dl>
          </CardBody>
        </Card>
        {waiting ? <Decision detail={d} own={own} onSaved={saved} /> : null}
      </div>
    </>
  );
}

function Points({ points }: { points: readonly string[] }) {
  return (
    <ul className="list-disc pl-5">
      {points.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  );
}

function Decision({
  detail: d,
  own,
  onSaved,
}: {
  detail: DataRequestDetail;
  own: boolean;
  onSaved: (d: DataRequestDetail) => Promise<void>;
}) {
  const api = useApi();
  const [deciding, setDeciding] = useState<'approve' | 'refuse' | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const approving = deciding === 'approve';
  const path = { params: { path: { id: d.request.id } } };
  const asksForText = !approving || d.needsGuardianAgreement;

  function start(to: 'approve' | 'refuse') {
    setText('');
    setError(null);
    setDeciding(to);
  }

  async function decide() {
    setBusy(true);
    setError(null);
    try {
      const { data } = approving
        ? await api.fetch.POST(`${DESK}/{id}/approve`, {
            ...path,
            body: { guardianAgreement: d.needsGuardianAgreement ? text.trim() : null },
          })
        : await api.fetch.POST(`${DESK}/{id}/refuse`, { ...path, body: { reason: text.trim() } });
      toast.success(
        approving ? 'Approved. The account is being deleted.' : 'Refused. They are being told.'
      );
      setDeciding(null);
      await onSaved(data!);
    } catch (e) {
      setError(
        (isApiError(e) ? Object.values(e.fieldErrors)[0]?.[0] : undefined) ?? userMessage(e)
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Decide" />
      <CardBody className="flex flex-col gap-4">
        {d.blockers.length > 0 ? (
          <Alert tone="warning" title="Settle this before approving">
            <Points points={d.blockers} />
          </Alert>
        ) : null}
        {d.notes.length > 0 ? (
          <Alert tone="info" title="Good to know">
            <Points points={d.notes} />
          </Alert>
        ) : null}
        {own ? (
          <Alert tone="info">
            Someone else has to decide on a request you made or that is about you.
          </Alert>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button
              variant="destructive"
              disabled={d.blockers.length > 0}
              onClick={() => start('approve')}
            >
              Approve deletion
            </Button>
            <Button variant="neutral" onClick={() => start('refuse')}>
              Refuse
            </Button>
          </div>
        )}
      </CardBody>
      <Dialog open={deciding !== null} onOpenChange={(open) => !open && !busy && setDeciding(null)}>
        <DialogContent
          title={approving ? `Delete ${d.request.personName}’s account?` : 'Refuse this request?'}
          description={
            approving
              ? 'It is carried out within a few minutes and can’t be undone.'
              : 'The account stays as it is.'
          }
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
                disabled={asksForText && !text.trim()}
                onClick={() => void decide()}
              >
                {approving ? 'Delete the account' : 'Refuse request'}
              </Button>
            </>
          }
        >
          {asksForText ? (
            <Field
              label={approving ? 'Which guardian agreed, when and how?' : 'Why?'}
              hint={
                approving
                  ? 'This learner is under 18 and asked without a guardian.'
                  : 'They read this. Say what they can do next.'
              }
              required
              error={error ?? undefined}
            >
              <Textarea
                rows={4}
                maxLength={500}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
          ) : error ? (
            <Alert tone="danger">{error}</Alert>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
