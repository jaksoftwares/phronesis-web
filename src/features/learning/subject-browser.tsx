'use client';

import { BookOpen } from 'lucide-react';
import NextLink from 'next/link';
import { useId, useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardBody, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { useReferenceData } from '@/features/people/reference';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';

type Subject = components['schemas']['SubjectResponse'];

/** Learn → Subjects: every grade's subjects, the learner's own first. */
export function SubjectBrowser() {
  const api = useApi();
  const reference = useReferenceData();
  const profile = api.query.useQuery('get', '/api/v1/me/learner-profile', undefined, {
    retry: false,
  });
  const [chosen, setChosen] = useState<string | null>(null);

  if (reference.isPending || profile.isPending)
    return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (reference.isError)
    return <ErrorState error={reference.error} onRetry={() => void reference.refetch()} />;

  const grades = reference.data.grades;
  const ownGrade = profile.data ? String(profile.data.grade) : null;
  const grade = grades.find((g) => String(g.number) === (chosen ?? ownGrade)) ?? grades[0];
  const mine = new Set(
    profile.data && String(profile.data.grade) === String(grade?.number)
      ? profile.data.subjects
      : []
  );

  return (
    <>
      <PageHeader
        title="Subjects"
        description="What each subject covers in each grade, strand by strand, from the Kenyan curriculum."
      />
      {!grade ? (
        <EmptyState title="No subjects listed">
          No grade offers any subjects at the moment.
        </EmptyState>
      ) : (
        <div className="flex max-w-4xl flex-col gap-6">
          <Field label="Grade" className="max-w-xs">
            <Select
              options={grades.map((g) => ({
                value: String(g.number),
                label: String(g.number) === ownGrade ? `${g.name} (your grade)` : g.name,
              }))}
              value={String(grade.number)}
              onValueChange={setChosen}
            />
          </Field>
          {mine.size > 0 ? (
            <SubjectList
              title="Your subjects"
              grade={Number(grade.number)}
              subjects={grade.subjects.filter((s) => mine.has(s.code))}
            />
          ) : null}
          <SubjectList
            title={mine.size > 0 ? `Other subjects in ${grade.name}` : `Subjects in ${grade.name}`}
            grade={Number(grade.number)}
            subjects={grade.subjects.filter((s) => !mine.has(s.code))}
          />
        </div>
      )}
    </>
  );
}

function SubjectList({
  title,
  grade,
  subjects,
}: {
  title: string;
  grade: number;
  subjects: readonly Subject[];
}) {
  const headingId = useId();
  if (subjects.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-h3 text-ink font-semibold">
        {title}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {subjects.map((s) => (
          <li key={s.code}>
            <NextLink href={`/learn/subjects/${grade}/${s.code}`} className="group block h-full">
              <Card className="group-hover:border-crimson h-full transition-colors">
                <CardBody className="flex items-center gap-3">
                  <BookOpen className="text-crimson size-5 shrink-0" aria-hidden="true" />
                  <span className="text-body text-ink font-semibold group-hover:underline">
                    {s.name}
                  </span>
                </CardBody>
              </Card>
            </NextLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
