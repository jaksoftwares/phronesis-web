'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { save } from '@/features/commerce/orders';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate, formatDateTime } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import { fileSize, requestStatus, underWay, type MyDataRequest } from './privacy';

const MINE = '/api/v1/me/data-requests';

/** Your account → Your data: a copy of it, deleting the account, and what was asked for before. */
export function MyPrivacy() {
  const api = useApi();
  const requests = api.query.useQuery('get', MINE, undefined, {
    refetchInterval: (query) => (query.state.data?.some(underWay) ? 5000 : false),
  });
  const refresh = () => requests.refetch();

  return (
    <>
      <PageHeader
        title="Your data"
        description="Get a copy of what Phronesis holds about you, or ask for your account to be deleted."
      />
      <div className="flex max-w-3xl flex-col gap-6">
        <CopyCard onAsked={refresh} />
        {requests.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : requests.isError ? (
          <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
        ) : requests.data.length > 0 ? (
          <Card>
            <CardHeader title="Your requests" />
            <ul aria-label="Your requests" className="divide-line flex flex-col divide-y">
              {requests.data.map((r) => (
                <RequestRow key={r.id} request={r} onChanged={refresh} />
              ))}
            </ul>
          </Card>
        ) : null}
        <DeletionCard onAsked={refresh} />
      </div>
    </>
  );
}

function CopyCard({ onAsked }: { onAsked: () => Promise<unknown> }) {
  const api = useApi();
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    try {
      await api.fetch.POST(`${MINE}/copy`);
      toast.success('We’re making your copy, and will tell you when it’s ready.');
      await onAsked();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Get a copy of your data"
        description="We put it in one file and tell you when it’s ready. You can download it for 7 days."
      />
      <CardBody>
        <Button variant="secondary" loading={busy} onClick={() => void ask()}>
          Ask for a copy
        </Button>
      </CardBody>
    </Card>
  );
}

function RequestRow({
  request: r,
  onChanged,
}: {
  request: MyDataRequest;
  onChanged: () => Promise<unknown>;
}) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const status = requestStatus(r);
  const path = { params: { path: { id: r.id } } };
  const title =
    r.kind === 'Copy'
      ? 'Copy of your data'
      : r.forSomeoneElse
        ? `Delete ${r.personName}’s account`
        : 'Delete your account';

  async function download() {
    setBusy(true);
    try {
      const { data, response } = await api.fetch.GET(`${MINE}/{id}/file`, {
        ...path,
        parseAs: 'blob',
      });
      await save(response, data, 'phronesis-my-data.zip');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-body text-ink font-semibold">{title}</p>
          <p className="text-body-s text-ink-2">
            Asked {formatDateTime(r.requestedAt)}
            {r.decideBy ? ` · We aim to answer by ${formatDate(r.decideBy)}` : ''}
            {r.kind === 'Copy' && r.status === 'Completed' && r.expiresAt
              ? ` · Download until ${formatDateTime(r.expiresAt)}`
              : ''}
          </p>
        </div>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </div>
      {r.refusalReason || r.problem ? (
        <Alert tone="warning">{r.refusalReason ?? r.problem}</Alert>
      ) : null}
      {r.kind === 'Copy' && r.status === 'Completed' ? (
        <div>
          <Button
            size="sm"
            loading={busy}
            leadingIcon={<Download aria-hidden="true" />}
            onClick={() => void download()}
          >
            {r.sizeBytes ? `Download (${fileSize(r.sizeBytes)})` : 'Download'}
          </Button>
        </div>
      ) : null}
      {r.kind === 'Deletion' && r.canWithdraw ? (
        <div>
          <Button size="sm" variant="neutral" onClick={() => setWithdrawing(true)}>
            Take this request back
          </Button>
          <ConfirmDialog
            open={withdrawing}
            onOpenChange={setWithdrawing}
            title="Take this request back?"
            description="The account stays as it is. You can ask again at any time."
            confirmLabel="Take it back"
            cancelLabel="Leave it"
            onConfirm={async () => {
              try {
                await api.fetch.DELETE(`${MINE}/{id}`, path);
                toast.success('Taken back. Nothing will be deleted.');
                await onChanged();
              } catch (e) {
                toast.error(userMessage(e));
                throw e;
              }
            }}
          />
        </div>
      ) : null}
    </li>
  );
}

const ME = 'me';

function DeletionCard({ onAsked }: { onAsked: () => Promise<unknown> }) {
  const api = useApi();
  const { session } = useSession();
  const guardian = session?.roles.includes('guardian') ?? false;
  const linked = api.query.useQuery('get', '/api/v1/me/linked-learners', {}, { enabled: guardian });
  // Adult learners ask for themselves.
  const learners = (linked.data ?? []).filter(
    (l) => l.status === 'Active' && l.learnerId && l.isMinor
  );
  const [open, setOpen] = useState(false);
  const [whose, setWhose] = useState(ME);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    try {
      await api.fetch.POST(`${MINE}/deletion`, {
        body: { learnerId: whose === ME ? null : whose, reason: reason.trim() || null },
      });
      toast.success('We’ve received your request. Nothing is deleted until staff approve it.');
      setOpen(false);
      setWhose(ME);
      setReason('');
      await onAsked();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Delete an account"
        description={
          learners.length > 0
            ? 'Yours, or that of a learner under 18 linked to you.'
            : 'Staff check the request first, and answer within 14 days.'
        }
      />
      <CardBody className="flex flex-col gap-4">
        <p className="text-body text-ink">
          Once approved, the account and its personal details are deleted, and this can’t be undone.
          We keep only the records we must, such as payments, classes held and safeguarding records.
        </p>
        <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
          <div>
            <Button variant="neutral" onClick={() => setOpen(true)}>
              Ask to delete an account
            </Button>
          </div>
          <DialogContent
            title="Ask to delete an account"
            description="Nothing is deleted until staff approve it, and you can take the request back before then. Get a copy of the data first if you want to keep it."
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="neutral" disabled={busy}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button variant="destructive" loading={busy} onClick={() => void ask()}>
                  Send request
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-4">
              {learners.length > 0 ? (
                <Field label="Whose account?" required>
                  <Select
                    value={whose}
                    onValueChange={setWhose}
                    options={[
                      { value: ME, label: 'Mine' },
                      ...learners.map((l) => ({
                        value: l.learnerId!,
                        label: l.name ?? 'Learner',
                      })),
                    ]}
                  />
                </Field>
              ) : null}
              <Field label="Why?" optionalText="optional">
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
      </CardBody>
    </Card>
  );
}
