'use client';

import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Alert, Card, CardBody, Skeleton } from '@/components/ui/display';
import { Stepper } from '@/components/ui/navigation';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ErrorState } from '@/components/ui/states';
import { serverErrors, WithReference } from '@/features/people/details-forms';
import type { ReferenceData } from '@/features/people/reference';
import { useApi } from '@/lib/api/provider';
import {
  STEPS,
  useMyApplication,
  useStoreApplication,
  type TeacherApplication,
} from './application';
import { NotEditable } from './not-editable';

const MAX_COMPETENCES = 30;

const key = (grade: number, subject: string) => `${grade}:${subject}`;

/** Step 2 of the application: the grades and subjects the applicant can teach. */
export function SubjectsStep() {
  const application = useMyApplication();
  return (
    <>
      <PageHeader
        title="What you teach"
        description="Tick each subject you can teach, in each grade. Choose what you know well: reviewers check it against your qualifications and experience."
      />
      <Stepper steps={STEPS.map((s) => s.label)} current={1} className="mb-6 max-w-xl" />
      {application.isPending ? (
        <Skeleton className="h-96 w-full max-w-2xl" />
      ) : application.isError ? (
        <ErrorState error={application.error} onRetry={() => void application.refetch()} />
      ) : !application.data.isEditable ? (
        <NotEditable />
      ) : application.data.details === null ? (
        <Alert tone="info" title="Your details come first" className="max-w-2xl">
          Fill in your details, then choose what you teach.{' '}
          <NextLink href={STEPS[0].href} className="text-crimson font-semibold underline">
            Go to your details
          </NextLink>
        </Alert>
      ) : (
        <WithReference>
          {(data) => <SubjectFields data={data} application={application.data} />}
        </WithReference>
      )}
    </>
  );
}

function SubjectFields({
  data,
  application,
}: {
  data: ReferenceData;
  application: TeacherApplication;
}) {
  const api = useApi();
  const router = useRouter();
  const store = useStoreApplication();
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set(application.competences.map((c) => key(Number(c.grade), c.subjectCode)))
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggle(grade: number, subject: string, on: boolean) {
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(key(grade, subject));
      else next.delete(key(grade, subject));
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (chosen.size === 0)
      return setError('Choose at least one subject you can teach, and the grades.');
    if (chosen.size > MAX_COMPETENCES)
      return setError(
        `Choose up to ${MAX_COMPETENCES} grade and subject pairs: the ones you teach best. You have ${chosen.size}.`
      );
    setError(null);
    setBusy(true);
    try {
      const { data: saved } = await api.fetch.PUT('/api/v1/me/teacher-application/competences', {
        body: {
          competences: [...chosen].map((k) => {
            const [grade, subjectCode] = k.split(':');
            return { grade: Number(grade), subjectCode: subjectCode! };
          }),
        },
      });
      if (saved) store(saved);
      router.push(STEPS[2].href);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setError(message ?? fields.competences ?? Object.values(fields)[0] ?? null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-6">
      {error ? (
        <Alert tone="danger" title="Your subjects weren't saved">
          {error}
        </Alert>
      ) : null}
      {data.levels.map(({ code: level, name: title }) => (
        <LevelTable
          key={level}
          data={data}
          level={level}
          title={title}
          chosen={chosen}
          onToggle={toggle}
        />
      ))}
      <p className="text-body-s text-ink-2" aria-live="polite">
        {chosen.size} chosen{chosen.size > MAX_COMPETENCES ? ` (at most ${MAX_COMPETENCES})` : ''}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          Save and continue
        </Button>
        <NextLink href={STEPS[0].href} className={buttonVariants({ variant: 'tertiary' })}>
          Back to your details
        </NextLink>
      </div>
    </form>
  );
}

function LevelTable({
  data,
  level,
  title,
  chosen,
  onToggle,
}: {
  data: ReferenceData;
  /** The school level's code, from the reference data. */
  level: string;
  title: string;
  chosen: ReadonlySet<string>;
  onToggle: (grade: number, subject: string, on: boolean) => void;
}) {
  const grades = data.grades.filter((g) => g.level === level);
  if (grades.length === 0) return null;
  const subjects = new Map<string, string>();
  for (const g of grades) for (const s of g.subjects) subjects.set(s.code, s.name);

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <h2 className="text-h4 text-ink font-semibold">{title}</h2>
        <ScrollArea label="Subjects and grades">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">{title}: subjects you can teach, by grade</caption>
            <thead>
              <tr className="border-line border-b">
                <th scope="col" className="text-body-s text-ink-2 py-2 pr-3 font-semibold">
                  Subject
                </th>
                {grades.map((g) => (
                  <th
                    key={g.number}
                    scope="col"
                    className="text-body-s text-ink-2 w-20 px-1 py-2 text-center font-semibold"
                  >
                    {g.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...subjects.entries()].map(([code, name]) => (
                <tr key={code} className="border-line border-b last:border-b-0">
                  <th scope="row" className="text-body text-ink py-1 pr-3 font-normal">
                    {name}
                  </th>
                  {grades.map((g) => {
                    const grade = Number(g.number);
                    const offered = g.subjects.some((s) => s.code === code);
                    return (
                      <td key={g.number} className="px-1 py-1 text-center">
                        {offered ? (
                          <Checkbox
                            className="justify-center"
                            label={<span className="sr-only">{`${name}, ${g.name}`}</span>}
                            checked={chosen.has(key(grade, code))}
                            onCheckedChange={(on) => onToggle(grade, code, on === true)}
                          />
                        ) : (
                          <>
                            <span className="text-ink-3" aria-hidden="true">
                              –
                            </span>
                            <span className="sr-only">Not offered in {g.name}</span>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </CardBody>
    </Card>
  );
}
