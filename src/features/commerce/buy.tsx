'use client';

import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { RadioGroup } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, Skeleton } from '@/components/ui/display';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { PublishedPolicyNote } from '@/features/legal/published-policy-note';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatKes } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import { durationLabel, grantLabel } from './plan-labels';

type OfferedPlan = components['schemas']['OfferedPlan'];
type Audience = components['schemas']['PlanAudience'];

const SELF = 'self';

const AUDIENCE: Record<Audience, { title: string; description: string }> = {
  Learner: {
    title: 'For learners',
    description: 'Premium notes, videos, papers and mock exams for as long as the plan runs.',
  },
  Teacher: {
    title: 'Teacher Arena licence',
    description: 'Teach and contribute on Phronesis while your licence runs.',
  },
};

/** Who the signed-in person can buy for: themselves, and the learners linked to them. */
function useBuyers() {
  const api = useApi();
  const { session } = useSession();
  const roles = new Set(session?.roles ?? []);
  const isGuardian = roles.has('guardian');
  const learners = api.query.useQuery('get', '/api/v1/me/linked-learners', undefined, {
    enabled: isGuardian,
  });
  const linked = (learners.data ?? []).filter(
    (l): l is typeof l & { learnerId: string } => l.status === 'Active' && l.learnerId != null
  );
  return {
    learner: roles.has('learner'),
    teacher: roles.has('teacher'),
    linked,
    pending: isGuardian && learners.isPending,
  };
}

/** Plans on sale for the person signed in, and buying one: the invoice opens with how to pay. */
export function PlanCatalogue() {
  const api = useApi();
  const plans = api.query.useQuery('get', '/api/v1/plans');
  const buyers = useBuyers();
  const [buying, setBuying] = useState<OfferedPlan | null>(null);

  const audiences: Audience[] = [
    ...(buyers.learner || buyers.linked.length > 0 ? (['Learner'] as const) : []),
    ...(buyers.teacher ? (['Teacher'] as const) : []),
  ];

  const body = (() => {
    if (plans.isPending || buyers.pending) return <Skeleton className="h-72 w-full" />;
    if (plans.isError)
      return <ErrorState error={plans.error} onRetry={() => void plans.refetch()} />;
    if (audiences.length === 0)
      return (
        <EmptyState title="Plans are for learners, their parents and teachers">
          Parents and guardians can buy once a learner is linked to them.
        </EmptyState>
      );
    return audiences.map((audience) => {
      const offered = plans.data.filter((p) => p.audience === audience);
      return (
        <section
          key={audience}
          aria-labelledby={`plans-${audience}`}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1">
            <h2 id={`plans-${audience}`} className="text-h2 text-ink font-bold">
              {AUDIENCE[audience].title}
            </h2>
            <p className="text-body-s text-ink-2">{AUDIENCE[audience].description}</p>
          </div>
          {offered.length === 0 ? (
            <p className="text-body-s text-ink-2">No plans are on sale right now.</p>
          ) : (
            <ul
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
              aria-label={AUDIENCE[audience].title}
            >
              {offered.map((plan) => (
                <li key={plan.id}>
                  <PlanCard plan={plan} onBuy={() => setBuying(plan)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      );
    });
  })();

  return (
    <>
      <PageHeader
        title="Plans"
        description="Choose a plan, then pay on M-PESA with the invoice number as the account. Access starts once the payment is confirmed."
      />
      <div className="flex flex-col gap-10">{body}</div>
      {buying ? (
        <BuyDialog
          plan={buying}
          forSelf={buying.audience === 'Teacher' ? buyers.teacher : buyers.learner}
          learners={buying.audience === 'Learner' ? buyers.linked : []}
          onClose={() => setBuying(null)}
        />
      ) : null}
    </>
  );
}

function PlanCard({ plan, onBuy }: { plan: OfferedPlan; onBuy: () => void }) {
  return (
    <Card className="h-full">
      <CardBody className="flex h-full flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-h3 text-ink font-bold">{plan.name}</h3>
          <p className="text-ink">
            <span className="text-h2 font-bold tabular-nums">{formatKes(plan.price)}</span>
            <span className="text-ink-2"> for {durationLabel(plan.duration)}</span>
          </p>
          {plan.description ? <p className="text-body-s text-ink-2">{plan.description}</p> : null}
        </div>
        <ul className="flex flex-1 flex-col gap-2" aria-label={`What ${plan.name} includes`}>
          {plan.entitlements.map((g) => (
            <li key={g.key} className="text-body-s text-ink flex gap-2">
              <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {grantLabel(g)}
            </li>
          ))}
        </ul>
        <Button onClick={onBuy} aria-label={`Choose ${plan.name}`}>
          Choose
        </Button>
      </CardBody>
    </Card>
  );
}

function BuyDialog({
  plan,
  forSelf,
  learners,
  onClose,
}: {
  plan: OfferedPlan;
  forSelf: boolean;
  learners: readonly { learnerId: string; name: string | null }[];
  onClose: () => void;
}) {
  const api = useApi();
  const router = useRouter();
  const options = [
    ...(forSelf ? [{ value: SELF, label: 'Yourself' }] : []),
    ...learners.map((l) => ({ value: l.learnerId, label: l.name ?? 'Linked learner' })),
  ];
  const [forWhom, setForWhom] = useState(options[0]?.value ?? SELF);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function buy() {
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/orders', {
        body: { planId: plan.id, forLearnerId: forWhom === SELF ? null : forWhom },
      });
      if (data) router.push(`/account/orders/${data.id}`);
    } catch (e) {
      setError(userMessage(e));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        title={`${plan.name}, ${formatKes(plan.price)}`}
        description={`${durationLabel(plan.duration)} from when your payment is confirmed. You get an invoice to pay on M-PESA; if one is already open for this plan, it opens instead.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void buy()}>
              Get the invoice
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {options.length > 1 ? (
            <div className="flex flex-col gap-1">
              <p id="buy-for" className="text-body-s text-ink-2 font-semibold">
                Who is it for?
              </p>
              <RadioGroup
                aria-labelledby="buy-for"
                options={options}
                value={forWhom}
                onValueChange={setForWhom}
              />
            </div>
          ) : options.length === 1 && options[0]?.value !== SELF ? (
            <p className="text-body">For {options[0]?.label}.</p>
          ) : null}
          <PublishedPolicyNote kinds={['Refunds']} before="Before you pay" />
          {error ? <Alert tone="danger">{error}</Alert> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
