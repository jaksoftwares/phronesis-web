'use client';

import { ArrowRight, CircleCheck, Circle } from 'lucide-react';
import NextLink from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { buttonVariants } from '@/components/ui/button';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { ErrorState } from '@/components/ui/states';
import { formatDateTime } from '@/lib/format';
import { useReferenceData, countyName, subjectName } from '@/features/people/reference';
import {
  isStepDone,
  nextStep,
  STATUS,
  STEPS,
  useMyApplication,
  type StepKey,
  type TeacherApplication,
} from './application';
import { OnboardingCard, StandingNotice } from './onboarding-card';

/** Teacher Arena home for an applicant: where the application is, the steps, and its history. */
export function ApplicationOverview() {
  const application = useMyApplication();

  return (
    <>
      <PageHeader
        title="Your application to teach"
        description="Tell us about yourself and what you teach. Our academic reviewers check every application before anyone teaches on Phronesis."
      />
      {application.isPending ? (
        <Skeleton className="h-64 w-full max-w-3xl" />
      ) : application.isError ? (
        <ErrorState error={application.error} onRetry={() => void application.refetch()} />
      ) : (
        <Overview application={application.data} />
      )}
    </>
  );
}

function Overview({ application }: { application: TeacherApplication }) {
  const status = STATUS[application.status];
  const latestNote = [...application.history].reverse().find((h) => h.note)?.note;
  const next = application.isEditable ? nextStep(application) : null;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <StandingNotice application={application} />
      <OnboardingCard application={application} />
      <Card>
        <CardBody className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-h4 text-ink font-semibold">Where your application is</h2>
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </div>
          <p className="text-body text-ink-2">{status.next}</p>
          {latestNote &&
          (application.status === 'ChangesRequested' || application.status === 'Rejected') ? (
            <Alert
              tone={application.status === 'Rejected' ? 'danger' : 'warning'}
              title={
                application.status === 'Rejected'
                  ? 'Reason'
                  : 'What our reviewer asked you to change'
              }
            >
              {latestNote}
            </Alert>
          ) : null}
          {application.interview ? (
            <Alert tone="info" title="Your interview">
              <p>
                {formatDateTime(application.interview.at)}, on Google Meet:{' '}
                <a
                  href={application.interview.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-crimson font-semibold break-all underline"
                >
                  {application.interview.meetLink}
                </a>
              </p>
              <p className="mt-1">
                Join from a quiet place with your camera on, and have your ID with you.
              </p>
            </Alert>
          ) : null}
          {next ? (
            <div>
              <NextLink href={next.href} className={buttonVariants()}>
                {application.started ? 'Continue' : 'Start your application'}
                <ArrowRight className="size-4" aria-hidden="true" />
              </NextLink>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Your application" />
        <CardBody>
          <ol className="divide-line flex flex-col divide-y" aria-label="Application steps">
            {STEPS.map((step, index) => (
              <StepRow key={step.key} number={index + 1} step={step} application={application} />
            ))}
          </ol>
        </CardBody>
      </Card>

      {application.history.length > 0 ? (
        <Card>
          <CardHeader title="History" />
          <CardBody>
            <ol className="flex flex-col gap-4" aria-label="Application history">
              {[...application.history].reverse().map((h, i) => (
                <li key={`${h.at}-${i}`} className="flex flex-col gap-0.5">
                  <span className="text-body text-ink font-semibold">
                    {h.status === 'Draft' ? 'Started' : STATUS[h.status].label}
                  </span>
                  <span className="text-body-s text-ink-3">
                    {formatDateTime(h.at)} · {h.byYou ? 'by you' : 'by our reviewer'}
                  </span>
                  {h.note ? <p className="text-body-s text-ink-2 mt-1">{h.note}</p> : null}
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

function StepRow({
  number,
  step,
  application,
}: {
  number: number;
  step: (typeof STEPS)[number];
  application: TeacherApplication;
}) {
  const done = isStepDone(application, step.key);
  const action = step.key === 'submit' ? 'Review' : done ? 'Change' : 'Fill in';
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex min-w-0 gap-3">
        {done ? (
          <CircleCheck className="text-success mt-0.5 size-5 shrink-0" aria-hidden="true" />
        ) : (
          <Circle className="text-ink-3 mt-0.5 size-5 shrink-0" aria-hidden="true" />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-body text-ink font-semibold">
            {number}. {step.label}
            <span className="sr-only">{done ? ' (done)' : ' (to do)'}</span>
          </span>
          {done ? <StepSummary step={step.key} application={application} /> : null}
        </div>
      </div>
      {application.isEditable ? (
        <NextLink
          href={step.href}
          className={buttonVariants({
            variant: done && step.key !== 'submit' ? 'secondary' : 'primary',
            size: 'sm',
          })}
          aria-label={`${action} ${step.label.toLowerCase()}`}
        >
          {action}
        </NextLink>
      ) : null}
    </li>
  );
}

export function StepSummary({
  step,
  application,
}: {
  step: StepKey;
  application: TeacherApplication;
}) {
  const reference = useReferenceData();
  if (step === 'documents') {
    const count = application.documents.length;
    const turnedDown = application.documents.filter((d) => d.status === 'Rejected').length;
    return (
      <p className="text-body-s text-ink-2">
        {count} {count === 1 ? 'document' : 'documents'} uploaded
        {turnedDown > 0 ? ` · ${turnedDown} not accepted` : ''}
      </p>
    );
  }
  if (step === 'submit') {
    return application.submittedAt ? (
      <p className="text-body-s text-ink-2">Sent {formatDateTime(application.submittedAt)}</p>
    ) : null;
  }
  if (step === 'details' && application.details) {
    const d = application.details;
    const years = Number(d.yearsOfExperience);
    return (
      <p className="text-body-s text-ink-2">
        {countyName(reference.data, d.countyCode)} · {years} {years === 1 ? 'year' : 'years'} of
        teaching · {d.qualifications.map((q) => q.title).join(', ')}
      </p>
    );
  }

  const byGrade = new Map<number, string[]>();
  for (const c of application.competences) {
    const grade = Number(c.grade);
    byGrade.set(grade, [...(byGrade.get(grade) ?? []), subjectName(reference.data, c.subjectCode)]);
  }
  return (
    <ul className="text-body-s text-ink-2 flex flex-col gap-0.5">
      {[...byGrade.entries()].map(([grade, subjects]) => (
        <li key={grade}>
          <span className="text-ink font-semibold">Grade {grade}:</span> {subjects.join(', ')}
        </li>
      ))}
    </ul>
  );
}
