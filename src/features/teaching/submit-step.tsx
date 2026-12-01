'use client';

import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Alert, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Stepper } from '@/components/ui/navigation';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { serverErrors } from '@/features/people/details-forms';
import { useApi } from '@/lib/api/provider';
import { StepSummary } from './application-overview';
import {
  DOCUMENT_TYPES,
  isStepDone,
  STEPS,
  useMyApplication,
  useStoreApplication,
  type TeacherApplication,
} from './application';
import { NotEditable } from './not-editable';

export const DECLARATION =
  'I confirm that the information and documents in my application are true and my own. I understand that Phronesis may check them, and that false information means my application will not be approved.';

/** Step 4: check everything, confirm the declaration and send the application to the reviewers. */
export function SubmitStep() {
  const application = useMyApplication();
  return (
    <>
      <PageHeader
        title="Review and submit"
        description="Check your application. Once you submit it, it goes to our reviewers and can't be changed unless they ask you to."
      />
      <Stepper steps={STEPS.map((s) => s.label)} current={3} className="mb-6 max-w-xl" />
      {application.isPending ? (
        <Skeleton className="h-96 w-full max-w-2xl" />
      ) : application.isError ? (
        <ErrorState error={application.error} onRetry={() => void application.refetch()} />
      ) : !application.data.isEditable ? (
        <NotEditable />
      ) : (
        <Review application={application.data} />
      )}
    </>
  );
}

function Review({ application }: { application: TeacherApplication }) {
  const api = useApi();
  const router = useRouter();
  const store = useStoreApplication();
  const [declared, setDeclared] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resubmitting = application.status === 'ChangesRequested';
  const steps = STEPS.filter((s) => s.key !== 'submit');
  const missingSteps = steps.filter(
    (s) => !isStepDone(application, s.key) && s.key !== 'documents'
  );
  const missingDocuments = application.requiredDocuments.filter((r) => !r.provided);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!declared) {
      setError('Tick the box to confirm your application is true and your own.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/teacher-application/submit', {
        body: { declaration: true },
      });
      if (data) store(data);
      toast.success(
        resubmitting ? 'Your application has been sent again.' : 'Your application has been sent.'
      );
      router.push('/teach');
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setError(message ?? fields.declaration ?? null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-6">
      {!application.canSubmit ? (
        <Alert tone="warning" title="Your application isn't complete yet">
          <ul className="list-disc pl-5">
            {missingSteps.map((s) => (
              <li key={s.key}>
                <NextLink href={s.href} className="text-crimson font-semibold underline">
                  {s.label}
                </NextLink>
              </li>
            ))}
            {missingDocuments.map((r) => (
              <li key={r.type}>
                <NextLink href={STEPS[2].href} className="text-crimson font-semibold underline">
                  {DOCUMENT_TYPES[r.type].label}
                </NextLink>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <Card>
        <CardHeader title="Your application" />
        <CardBody>
          <ul className="divide-line flex flex-col divide-y" aria-label="What you are submitting">
            {steps.map((s) => (
              <li
                key={s.key}
                className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-body text-ink font-semibold">{s.label}</span>
                  {isStepDone(application, s.key) || s.key === 'documents' ? (
                    <StepSummary step={s.key} application={application} />
                  ) : (
                    <span className="text-body-s text-ink-3">Not filled in yet</span>
                  )}
                </div>
                <NextLink
                  href={s.href}
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  aria-label={`Change ${s.label.toLowerCase()}`}
                >
                  Change
                </NextLink>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      {application.canSubmit ? (
        <Card>
          <CardBody className="flex flex-col gap-4">
            {error ? (
              <Alert tone="danger" title="Your application wasn't sent">
                {error}
              </Alert>
            ) : null}
            <Checkbox
              label={DECLARATION}
              checked={declared}
              onCheckedChange={(checked) => setDeclared(checked === true)}
              aria-invalid={error && !declared ? true : undefined}
            />
            <div>
              <Button type="submit" loading={busy}>
                {resubmitting ? 'Send your application again' : 'Submit your application'}
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}
    </form>
  );
}
