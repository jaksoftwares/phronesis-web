'use client';

import { FileText } from 'lucide-react';
import NextLink from 'next/link';
import { Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';

const SLUGS = {
  Terms: 'terms',
  Privacy: 'privacy',
  TeacherAgreement: 'teacher-agreement',
} as const;

/** The versions of the terms and privacy notice the person accepted, each readable as it was. */
export function AgreementsCard() {
  const api = useApi();
  const agreements = api.query.useQuery('get', '/api/v1/me/agreements');

  const body = (() => {
    if (agreements.isPending) return <Skeleton className="h-20 w-full" />;
    if (agreements.isError)
      return <ErrorState error={agreements.error} onRetry={() => void agreements.refetch()} />;
    if (agreements.data.length === 0)
      return (
        <EmptyState icon={<FileText aria-hidden="true" />} title="Nothing accepted yet">
          When Phronesis publishes its terms or privacy notice, you&apos;ll be asked to read and
          accept them, and they&apos;ll be listed here.
        </EmptyState>
      );

    return (
      <ul className="divide-line flex flex-col divide-y" aria-label="Accepted agreements">
        {agreements.data.map((a) => {
          const slug = SLUGS[a.kind];
          return (
            <li
              key={`${a.kind}-${a.version}`}
              className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-body text-ink font-semibold">
                  {a.title}, version {a.version}
                </p>
                <p className="text-body-s text-ink-2">Accepted {formatDate(a.acceptedAt)}</p>
                <NextLink
                  href={`/legal/${slug}?version=${a.version}`}
                  aria-label={`Read version ${a.version} of the ${a.title.toLowerCase()}`}
                  className="text-body-s text-crimson self-start font-semibold hover:underline"
                >
                  Read version {a.version}
                </NextLink>
              </div>
              {a.isCurrent ? (
                <StatusPill tone="success">Current version</StatusPill>
              ) : (
                <StatusPill tone="neutral">Replaced by a newer version</StatusPill>
              )}
            </li>
          );
        })}
      </ul>
    );
  })();

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title="What you've agreed to"
        description="The terms of use and privacy notice you accepted, and when."
      />
      <CardBody>{body}</CardBody>
    </Card>
  );
}
