'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import {
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';

type SubscriptionView = components['schemas']['SubscriptionView'];
type SubscriptionState = components['schemas']['SubscriptionState'];

const STATE: Record<SubscriptionState, { label: string; tone: Tone }> = {
  Running: { label: 'Running', tone: 'success' },
  Scheduled: { label: 'Starts later', tone: 'info' },
  Suspended: { label: 'Suspended', tone: 'warning' },
  Ended: { label: 'Ended', tone: 'neutral' },
  Cancelled: { label: 'Cancelled', tone: 'warning' },
};

type Action = 'suspend' | 'resume' | 'cancel';

const ACTION: Record<
  Action,
  { button: string; title: string; description: string; done: string; destructive: boolean }
> = {
  suspend: {
    button: 'Suspend',
    title: 'Suspend',
    description:
      'Its access pauses now and comes back if you resume it. The end date doesn’t move.',
    done: 'suspended',
    destructive: false,
  },
  resume: {
    button: 'Resume',
    title: 'Resume',
    description: 'Its access comes back now, until the same end date.',
    done: 'resumed',
    destructive: false,
  },
  cancel: {
    button: 'Cancel plan',
    title: 'Cancel',
    description:
      'It ends now and what it granted is revoked. This can’t be undone. Record any refund separately.',
    done: 'cancelled',
    destructive: true,
  },
};

/** Staff Console → a person's plans: how each stands, and suspend, resume or cancel with a reason. */
export function SubscriptionsCard({ userId, name }: { userId: string; name: string }) {
  const api = useApi();
  const { session } = useSession();
  const list = api.query.useQuery('get', '/api/v1/admin/users/{userId}/subscriptions', {
    params: { path: { userId } },
  });
  const yours = session?.user.id === userId;
  const seesOrders = can(session, 'orders.view');

  return (
    <Card>
      <CardHeader
        title="Plans"
        description={
          yours
            ? 'Your own plans. Another member of staff must make any change.'
            : `${name} and whoever paid are emailed about every change, with your reason. Changes are recorded in the audit log with your name.`
        }
      />
      <CardBody>
        {list.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <p className="text-body-s text-ink-2">{name} hasn’t had a plan yet.</p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {list.data.map((s) => {
              const open =
                s.state === 'Running' || s.state === 'Scheduled' || s.state === 'Suspended';
              return (
                <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body text-ink font-semibold">{s.planName}</span>
                      <StatusPill tone={STATE[s.state].tone}>{STATE[s.state].label}</StatusPill>
                    </div>
                    <span className="text-body-s text-ink-2">
                      {formatDateTime(s.startsAt)} to {formatDateTime(s.endsAt)}
                      {seesOrders ? (
                        <>
                          {' · '}
                          <Link
                            href={`/staff/orders/${s.orderId}`}
                            className="text-crimson font-semibold hover:underline"
                          >
                            Order
                          </Link>
                        </>
                      ) : null}
                    </span>
                    {s.reason && s.changedAt ? (
                      <span className="text-body-s text-ink-2">
                        Changed {formatDateTime(s.changedAt)}: {s.reason}
                      </span>
                    ) : null}
                  </div>
                  {open && !yours ? (
                    <div className="flex flex-wrap gap-2">
                      {s.state === 'Suspended' ? (
                        <ChangeButton
                          subscription={s}
                          action="resume"
                          onDone={() => void list.refetch()}
                        />
                      ) : (
                        <ChangeButton
                          subscription={s}
                          action="suspend"
                          onDone={() => void list.refetch()}
                        />
                      )}
                      <ChangeButton
                        subscription={s}
                        action="cancel"
                        onDone={() => void list.refetch()}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function ChangeButton({
  subscription,
  action,
  onDone,
}: {
  subscription: SubscriptionView;
  action: Action;
  onDone: () => void;
}) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const text = ACTION[action];

  async function change() {
    if (!reason.trim()) {
      setError('Say why. The holder sees it.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST(`/api/v1/admin/subscriptions/{id}/${action}`, {
        params: { path: { id: subscription.id } },
        body: { reason: reason.trim() },
      });
      toast.success(`${subscription.planName} ${text.done}`);
      setOpen(false);
      setReason('');
      onDone();
    } catch (e) {
      setError(isApiError(e) ? (e.fieldErrors.reason?.[0] ?? e.message) : userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button
        variant={text.destructive ? 'destructive' : 'neutral'}
        size="sm"
        onClick={() => setOpen(true)}
      >
        {text.button}
      </Button>
      <DialogContent
        size="sm"
        title={`${text.title} ${subscription.planName}?`}
        description={text.description}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Keep as it is
              </Button>
            </DialogClose>
            <Button
              variant={text.destructive ? 'destructive' : 'primary'}
              loading={busy}
              onClick={() => void change()}
            >
              {text.button}
            </Button>
          </>
        }
      >
        <Field
          label="Reason"
          hint="Emailed to the holder, and to whoever paid."
          error={error}
          required
        >
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={500}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
