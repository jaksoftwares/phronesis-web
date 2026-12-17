'use client';

import NextLink from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardBody, Skeleton, StatusPill, type Tone } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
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

function when(s: SubscriptionView): string {
  switch (s.state) {
    case 'Scheduled':
      return `Starts ${formatDateTime(s.startsAt)}, runs until ${formatDateTime(s.endsAt)}`;
    case 'Running':
    case 'Suspended':
      return `Until ${formatDateTime(s.endsAt)}`;
    case 'Cancelled':
      return `Cancelled ${formatDateTime(s.changedAt ?? s.endsAt)}`;
    default:
      return `Ended ${formatDateTime(s.endsAt)}`;
  }
}

/** Account → Subscriptions: your plans, and those you paid for (a guardian's learners). */
export function MySubscriptions() {
  const api = useApi();
  const { session } = useSession();
  const subscriptions = api.query.useQuery('get', '/api/v1/me/subscriptions');
  const me = session?.user.id;

  return (
    <>
      <PageHeader
        title="Subscriptions"
        description="Plans you hold or paid for, and until when they run."
        actions={
          <Button asChild variant="secondary">
            <NextLink href="/plans">See plans</NextLink>
          </Button>
        }
      />
      {subscriptions.isPending ? (
        <Skeleton className="h-40 w-full max-w-3xl" />
      ) : subscriptions.isError ? (
        <ErrorState error={subscriptions.error} onRetry={() => void subscriptions.refetch()} />
      ) : subscriptions.data.length === 0 ? (
        <EmptyState title="No subscriptions yet">
          A plan starts here once its payment is confirmed.
        </EmptyState>
      ) : (
        <ul className="grid max-w-4xl gap-4 md:grid-cols-2" aria-label="Subscriptions">
          {subscriptions.data.map((s) => (
            <li key={s.id}>
              <Card className="h-full">
                <CardBody className="flex h-full flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-body text-ink font-semibold">{s.planName}</span>
                      {s.userId !== me && s.holderName ? (
                        <span className="text-body-s text-ink-3">For {s.holderName}</span>
                      ) : null}
                    </div>
                    <StatusPill tone={STATE[s.state].tone}>{STATE[s.state].label}</StatusPill>
                  </div>
                  <span className="text-body-s text-ink-2">{when(s)}</span>
                  {(s.state === 'Suspended' || s.state === 'Cancelled') && s.reason ? (
                    <span className="text-body-s text-ink-2">Reason: {s.reason}</span>
                  ) : null}
                  <TextLink href={`/account/orders/${s.orderId}`} className="mt-auto self-start">
                    See the order
                  </TextLink>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
