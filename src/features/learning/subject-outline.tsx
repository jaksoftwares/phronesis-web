'use client';

import NextLink from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { useApi } from '@/lib/api/provider';

/** Learn → Subjects → one subject in one grade: its strands, sub-strands and what learners should be able to do. */
export function SubjectOutlineView({ grade, code }: { grade: number; code: string }) {
  const api = useApi();
  const library = useEnabledFeatures().has('library');
  const outline = api.query.useQuery('get', '/api/v1/curriculum/grades/{grade}/subjects/{code}', {
    params: { path: { grade, code } },
  });

  if (outline.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (outline.isError)
    return <ErrorState error={outline.error} onRetry={() => void outline.refetch()} />;
  const data = outline.data;

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: 'Subjects', href: '/learn/subjects' },
          { label: `${data.subjectName}, ${data.gradeName}` },
        ]}
      />
      <PageHeader
        title={`${data.subjectName}, ${data.gradeName}`}
        description={data.source ? `Based on the ${data.source}.` : undefined}
      />
      {data.strands.length === 0 ? (
        <EmptyState title="No strands listed">
          Phronesis hasn&apos;t added this subject&apos;s strands and sub-strands for this grade.
        </EmptyState>
      ) : (
        <ol className="flex max-w-4xl flex-col gap-5" aria-label="Strands">
          {data.strands.map((strand) => (
            <li key={strand.id}>
              <Card>
                <CardHeader title={`${strand.number} ${strand.name}`} />
                <CardBody>
                  {strand.subStrands.length === 0 ? (
                    <p className="text-body-s text-ink-3">No sub-strands listed for this strand.</p>
                  ) : (
                    <ol
                      className="divide-line flex flex-col divide-y"
                      aria-label={`Sub-strands of ${strand.number} ${strand.name}`}
                    >
                      {strand.subStrands.map((sub) => (
                        <li key={sub.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                          <div className="flex flex-col gap-0.5">
                            <h3 className="text-body text-ink font-semibold">
                              {sub.number} {sub.name}
                            </h3>
                            <p className="text-body-s text-ink-3">
                              {sub.lessons != null ? `About ${Number(sub.lessons)} lessons` : null}
                              {sub.lessons != null && sub.prerequisites.length > 0 ? ' · ' : null}
                              {sub.prerequisites.length > 0
                                ? `Builds on ${sub.prerequisites
                                    .map(
                                      (p) =>
                                        `${Number(p.grade) === Number(data.grade) ? '' : `Grade ${Number(p.grade)} `}${p.number} ${p.name}`
                                    )
                                    .join(', ')}`
                                : null}
                            </p>
                          </div>
                          {sub.outcomes.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              <p className="text-body-s text-ink-2">
                                By the end, you should be able to:
                              </p>
                              <ul className="text-body-s text-ink list-disc pl-5">
                                {sub.outcomes.map((o) => (
                                  <li key={o.id}>{o.text}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          {library ? (
                            <NextLink
                              href={`/learn/library?grade=${Number(data.grade)}&subject=${data.subjectCode}&topic=${sub.id}`}
                              className="text-body-s text-crimson font-semibold hover:underline"
                            >
                              Resources for {sub.number} {sub.name}
                            </NextLink>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  )}
                </CardBody>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
