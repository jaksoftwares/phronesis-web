'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import NextLink from 'next/link';
import { Alert, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import { GuardianDetailsForm, LearnerDetailsForm } from './details-forms';
import { countyName, subjectName, useReferenceData } from './reference';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-body-s text-ink-3 font-semibold">{label}</dt>
      <dd className="text-body text-ink min-w-0">{children}</dd>
    </>
  );
}

/** The learner's own details, with the admission number, on the account page. */
export function LearnerDetailsCard() {
  const api = useApi();
  const reference = useReferenceData();
  const profile = api.query.useQuery('get', '/api/v1/me/learner-profile');
  const [editing, setEditing] = useState(false);

  const body = (() => {
    if (profile.isPending) return <Skeleton className="h-32 w-full" />;
    if (profile.isError)
      return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
    const p = profile.data;
    if (editing) {
      return (
        <LearnerDetailsForm
          initial={p}
          submitLabel="Save details"
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            toast.success('Your details are saved');
            void profile.refetch();
          }}
        />
      );
    }
    return (
      <div className="flex flex-col gap-5">
        {p.needsGuardianConsent ? (
          <Alert tone="warning" title="A parent or guardian needs to be linked">
            Because you&apos;re under 18, a parent or guardian needs to link to your account and
            give consent before you can buy a plan or join live classes.{' '}
            <NextLink
              href="/account/guardians"
              className="text-crimson font-semibold hover:underline"
            >
              Invite them
            </NextLink>
          </Alert>
        ) : null}
        <dl className="grid gap-4 sm:grid-cols-[11rem_1fr]">
          <Row label="Admission number">
            <span className="font-mono">{p.admissionNumber}</span>
          </Row>
          <Row label="Date of birth">{formatDate(`${p.dateOfBirth}T09:00:00Z`)}</Row>
          <Row label="Grade">Grade {p.grade}</Row>
          <Row label="Subjects">
            {p.subjects.map((s) => subjectName(reference.data, s)).join(', ')}
          </Row>
          <Row label="County">{countyName(reference.data, p.countyCode)}</Row>
        </dl>
        <div>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Change details
          </Button>
        </div>
      </div>
    );
  })();

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title="Learner details"
        description="Your admission number stays the same for as long as you study with Phronesis."
      />
      <CardBody>{body}</CardBody>
    </Card>
  );
}

/** A parent's or guardian's own details on the account page. */
export function GuardianDetailsCard() {
  const api = useApi();
  const reference = useReferenceData();
  const profile = api.query.useQuery('get', '/api/v1/me/guardian-profile');
  const [editing, setEditing] = useState(false);

  const body = (() => {
    if (profile.isPending) return <Skeleton className="h-24 w-full" />;
    if (profile.isError)
      return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
    const p = profile.data;
    if (editing) {
      return (
        <GuardianDetailsForm
          initial={p}
          submitLabel="Save details"
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            toast.success('Your details are saved');
            void profile.refetch();
          }}
        />
      );
    }
    return (
      <div className="flex flex-col gap-5">
        <dl className="grid gap-4 sm:grid-cols-[11rem_1fr]">
          <Row label="County">{countyName(reference.data, p.countyCode)}</Row>
          <Row label="Mobile number">{p.phoneNumber}</Row>
        </dl>
        <div>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Change details
          </Button>
        </div>
      </div>
    );
  })();

  return (
    <Card className="max-w-2xl">
      <CardHeader title="Parent or guardian details" />
      <CardBody>{body}</CardBody>
    </Card>
  );
}
