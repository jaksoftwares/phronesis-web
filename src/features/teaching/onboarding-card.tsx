'use client';

import { Circle, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Alert, Card, CardBody, CardHeader, StatusPill } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { toast } from '@/components/ui/toast';
import { serverErrors } from '@/features/people/details-forms';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import { useStoreApplication, type TeacherApplication } from './application';

/** Suspended or revoked: said plainly, with the reason the teacher was given. */
export function StandingNotice({ application }: { application: TeacherApplication }) {
  if (application.teacherStatus === 'Suspended')
    return (
      <Alert tone="warning" title="Your teaching account is suspended">
        <p>You can&apos;t teach or change your details until the suspension is lifted.</p>
        {application.standingReason ? (
          <p className="mt-1">Reason: {application.standingReason}</p>
        ) : null}
      </Alert>
    );
  if (application.teacherStatus === 'Revoked')
    return (
      <Alert tone="danger" title="Your approval to teach has been revoked">
        <p>
          You can no longer teach on Phronesis. Contact Phronesis support if you have questions.
        </p>
        {application.standingReason ? (
          <p className="mt-1">Reason: {application.standingReason}</p>
        ) : null}
      </Alert>
    );
  return null;
}

function Step({
  done,
  title,
  children,
}: {
  done: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      {done ? (
        <CircleCheck className="text-success mt-0.5 size-5 shrink-0" aria-hidden="true" />
      ) : (
        <Circle className="text-ink-3 mt-0.5 size-5 shrink-0" aria-hidden="true" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="text-body text-ink font-semibold">
          {title}
          <span className="sr-only">{done ? ' (done)' : ' (to do)'}</span>
        </span>
        {children}
      </div>
    </li>
  );
}

/** After approval: the teacher agreement, then the onboarding fee. Both are needed before teaching. */
export function OnboardingCard({ application }: { application: TeacherApplication }) {
  const onboarding = application.onboarding;
  if (!onboarding) return null;
  const active = application.teacherStatus === 'Active';

  return (
    <Card>
      <CardHeader
        title="Complete your onboarding"
        description="Two steps before your first class."
        action={active ? <StatusPill tone="success">Ready to teach</StatusPill> : undefined}
      />
      <CardBody>
        <ol className="flex flex-col gap-5" aria-label="Onboarding steps">
          <Step done={onboarding.agreementAccepted} title="1. Accept the teacher agreement">
            {onboarding.agreementAccepted ? (
              <p className="text-body-s text-ink-2">
                Accepted
                {onboarding.agreementAcceptedAt
                  ? ` on ${formatDate(onboarding.agreementAcceptedAt)}`
                  : ''}
                .{' '}
                <TextLink href="/legal/teacher-agreement" external>
                  Read the agreement
                </TextLink>
              </p>
            ) : onboarding.agreementVersion == null ? (
              <p className="text-body-s text-ink-2">
                Phronesis hasn&apos;t published the teacher agreement yet. Check back here.
              </p>
            ) : (
              <AcceptAgreement
                version={Number(onboarding.agreementVersion)}
                title={onboarding.agreementTitle ?? 'Teacher agreement'}
                disabled={application.teacherStatus !== 'Verified'}
              />
            )}
          </Step>
          <Step done={onboarding.feePaid} title="2. Pay the onboarding fee">
            <p className="text-body-s text-ink-2">
              {onboarding.feePaid
                ? 'Paid. Thank you.'
                : 'Not paid yet. Phronesis will contact you with the amount and how to pay.'}
            </p>
          </Step>
        </ol>
      </CardBody>
    </Card>
  );
}

function AcceptAgreement({
  version,
  title,
  disabled,
}: {
  version: number;
  title: string;
  disabled: boolean;
}) {
  const api = useApi();
  const store = useStoreApplication();
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function accept() {
    if (!agreed) return setError('Tick the box to accept the agreement.');
    setError(null);
    setBusy(true);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/teacher-application/agreement', {
        body: { version },
      });
      if (data) store(data);
      toast.success('Thank you. The teacher agreement is accepted.');
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setError(message ?? fields.agreements ?? Object.values(fields)[0] ?? null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-s text-ink-2">
        It covers how you conduct yourself, keeping learners safe, and the licence you give
        Phronesis for material you create.{' '}
        <TextLink href={`/legal/teacher-agreement?version=${version}`} external>
          Read the {title}
        </TextLink>
      </p>
      {error ? (
        <p className="text-body-s text-danger font-semibold" role="alert">
          {error}
        </p>
      ) : null}
      <Checkbox
        label={`I have read and accept the ${title} (version ${version}).`}
        checked={agreed}
        disabled={disabled}
        onCheckedChange={(checked) => setAgreed(checked === true)}
      />
      <div>
        <Button onClick={() => void accept()} loading={busy} disabled={disabled}>
          Accept the agreement
        </Button>
      </div>
    </div>
  );
}
