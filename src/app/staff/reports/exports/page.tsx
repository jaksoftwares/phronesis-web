import type { Metadata } from 'next';
import { ReportFiles } from '@/features/reports/report-files';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Report files', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="reports.view">
      <ReportFiles />
    </RequirePermission>
  );
}
