import { Check } from 'lucide-react';
import { Alert } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { durationLabel, grantLabel } from '@/features/commerce/plan-labels';
import { PolicyNote } from '@/features/legal/policy-note';
import type { components } from '@/lib/api/schema';
import { formatKes } from '@/lib/format';
import { Band, GetStarted, PAGE, PageIntro, Steps } from './parts';
import type { SiteFacts } from './site-facts';

type OfferedPlan = components['schemas']['OfferedPlan'];

/** The plans on sale now, as staff set them up, and how paying works. `plans` is null if they couldn't be read. */
export function Pricing({ facts, plans }: { facts: SiteFacts; plans: OfferedPlan[] | null }) {
  const learner = (plans ?? []).filter((p) => p.audience === 'Learner');
  const teacher = (plans ?? []).filter((p) => p.audience === 'Teacher' && facts.teachersCanApply);
  const store = facts.released.has('exam-store');
  return (
    <div className={PAGE}>
      <PageIntro title="Plans and prices">
        Prices are in Kenyan shillings. You pay by M-PESA, once for the length of the plan.
        {store ? ' You don’t need a plan to buy exam papers.' : ''}
      </PageIntro>
      <div className="mt-10 flex flex-col gap-12">
        {plans === null ? (
          <Alert tone="warning" title="We couldn't load the plans">
            Please refresh the page in a moment.
          </Alert>
        ) : learner.length + teacher.length === 0 ? (
          <p className="text-body-l text-ink-2">No plans are on sale right now.</p>
        ) : null}
        {learner.length > 0 ? (
          <PlanGroup id="learner" title="For learners" plans={learner} />
        ) : null}
        {teacher.length > 0 ? (
          <PlanGroup id="teacher" title="For teachers" plans={teacher} />
        ) : null}
      </div>
      <div className="mt-14">
        <Band id="paying" title="How paying works">
          <Steps
            label="Steps for paying"
            steps={[
              'Sign in and choose a plan, for yourself or for a learner linked to you. You get an invoice.',
              'Pay it on M-PESA, using the invoice number as the account number.',
              'Enter the M-PESA code in your account, so our staff can check the payment.',
              'The plan starts once the payment is confirmed.',
            ]}
          />
          <GetStarted
            signUpOpen={facts.released.has('registration')}
            signIn={{ label: 'Sign in to choose a plan', href: '/login?next=%2Fplans' }}
          />
          <PolicyNote kinds={['Refunds']} published={facts.published} before="Before you pay" />
          {store ? <TextLink href="/exams">Browse exam papers</TextLink> : null}
        </Band>
      </div>
    </div>
  );
}

function PlanGroup({
  id,
  title,
  plans,
}: {
  id: string;
  title: string;
  plans: readonly OfferedPlan[];
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <h2 id={id} className="font-heading text-h1 text-ink font-semibold">
        {title}
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => (
          <li
            key={plan.id}
            className="border-line bg-paper flex flex-col gap-4 rounded-lg border p-6"
          >
            <h3 className="text-h3 text-ink font-bold">{plan.name}</h3>
            <p className="text-body text-ink-2">
              <span className="font-heading text-h1 text-ink font-semibold tabular-nums">
                {formatKes(plan.price)}
              </span>{' '}
              for {durationLabel(plan.duration)}
            </p>
            {plan.description ? <p className="text-body text-ink-2">{plan.description}</p> : null}
            <ul aria-label={`What ${plan.name} includes`} className="flex flex-col gap-2">
              {plan.entitlements.map((g) => (
                <li key={g.key} className="text-body text-ink flex gap-2">
                  <Check className="text-success mt-0.5 size-5 shrink-0" aria-hidden="true" />
                  {grantLabel(g)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
