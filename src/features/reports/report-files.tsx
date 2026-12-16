'use client';

import { Download } from 'lucide-react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Alert, Skeleton, StatusPill, type Tone } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { subjectName, useReferenceData } from '@/features/people/reference';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { fileSize } from '@/features/privacy/privacy';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { isReleasedBy } from '@/lib/feature-gate';
import { formatDate, formatDateTime } from '@/lib/format';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';
import { useDownload } from './report-parts';
import { REPORT_KINDS, REPORTS, written } from './reports';

const EXPORTS = '/api/v1/reports/exports';
type Export = components['schemas']['ReportExportView'];

const STATUS: Record<Export['status'], { label: string; tone: Tone }> = {
  Queued: { label: 'Waiting its turn', tone: 'info' },
  Running: { label: 'Being made', tone: 'info' },
  Ready: { label: 'Ready', tone: 'success' },
  Failed: { label: 'Couldn’t be made', tone: 'danger' },
  Expired: { label: 'File deleted', tone: 'neutral' },
};

/** Staff Console → Reports: every report the person may open. */
export function ReportsIndex() {
  const features = useEnabledFeatures();
  const { session } = useSession();
  const reports = REPORT_KINDS.map((k) => REPORTS[k])
    .filter((r) => isReleasedBy(r.feature, (f) => features.has(f)))
    .filter((r) => !r.permission || can(session, r.permission));
  const links = [
    ...reports,
    {
      slug: 'counties',
      name: 'By county',
      description: 'People, sales and class activity in each of the 47 counties.',
    },
    {
      slug: 'coverage',
      name: 'Teacher coverage',
      description: 'Learners and teachers for each subject, and where teachers are missing.',
    },
    {
      slug: 'service-levels',
      name: 'Service levels',
      description: 'How quickly payments, help requests and reviews are dealt with.',
    },
  ];
  return (
    <>
      <PageHeader
        title="Reports"
        description="Figures over any period of up to a year, with the rows behind them."
        actions={<TextLink href="/staff/reports/exports">Report files</TextLink>}
      />
      <ul className="grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((r) => (
          <li
            key={r.slug}
            className="border-line bg-paper flex flex-col gap-1 rounded-lg border px-5 py-4"
          >
            <TextLink href={`/staff/reports/${r.slug}`} className="text-body-l font-semibold">
              {r.name}
            </TextLink>
            <p className="text-body-s text-ink-2">{r.description}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Staff Console → Reports → Report files: large reports the person asked for. */
export function ReportFiles() {
  const list = useApi().query.useQuery('get', EXPORTS, undefined, {
    refetchInterval: (query) =>
      query.state.data?.some((e) => e.status === 'Queued' || e.status === 'Running') ? 5000 : false,
  });

  return (
    <>
      <PageHeader
        title="Report files"
        description="Reports too large to download at once. Only you see the ones you asked for, and each is deleted after 7 days."
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: 'Reports', href: '/staff/reports' }, { label: 'Report files' }]}
          />
        }
      />
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState title="No files yet">
          When a <TextLink href="/staff/reports">report</TextLink> has too many rows to download at
          once, you can ask for its file there.
        </EmptyState>
      ) : (
        <ul className="divide-line border-line bg-paper flex max-w-4xl flex-col divide-y rounded-lg border">
          {list.data.map((e) => (
            <FileRow key={e.id} file={e} />
          ))}
        </ul>
      )}
    </>
  );
}

function FileRow({ file: e }: { file: Export }) {
  const api = useApi();
  const reference = useReferenceData();
  const { busy, download } = useDownload();
  const status = STATUS[e.status];
  const name = e.kind ? REPORTS[e.kind].name : e.fileName;
  const facts = [
    e.grade === null ? null : `Grade ${Number(e.grade)}`,
    e.subject ? subjectName(reference.data, e.subject) : null,
    e.plan ? `Plan ${e.plan}` : null,
    `Asked ${formatDateTime(e.requestedAt)}`,
    e.rows === null ? null : `${written(e.rows, 'Count')} rows`,
    e.status === 'Ready' && e.expiresAt ? `Download until ${formatDateTime(e.expiresAt)}` : null,
  ];
  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-body text-ink font-semibold">
            {name}, {formatDate(e.from)} to {formatDate(e.to)}
          </p>
          <p className="text-body-s text-ink-2">{facts.filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          {e.status === 'Ready' ? (
            <Button
              size="sm"
              loading={busy}
              leadingIcon={<Download aria-hidden="true" />}
              aria-label={`Download ${e.fileName}`}
              onClick={() =>
                void download(
                  () =>
                    api.fetch.GET(`${EXPORTS}/{id}/file`, {
                      params: { path: { id: e.id } },
                      parseAs: 'blob',
                    }),
                  e.fileName
                )
              }
            >
              {e.sizeBytes === null ? 'Download' : `Download (${fileSize(e.sizeBytes)})`}
            </Button>
          ) : null}
        </div>
      </div>
      {e.failureReason ? <Alert tone="warning">{e.failureReason}</Alert> : null}
    </li>
  );
}
