import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ReportPage } from '@/features/reports/report-page';
import { kindFromSlug, REPORTS } from '@/features/reports/reports';
import { RequirePermission } from '@/features/staff/require-permission';

type Props = { params: Promise<{ report: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const kind = kindFromSlug((await params).report);
  return { title: kind ? `${REPORTS[kind].name} report` : 'Report', robots: { index: false } };
}

export default async function Page({ params }: Props) {
  const kind = kindFromSlug((await params).report);
  if (!kind) notFound();
  return (
    <RequirePermission permission={REPORTS[kind].permission ?? 'reports.view'}>
      <Suspense>
        <ReportPage kind={kind} />
      </Suspense>
    </RequirePermission>
  );
}
