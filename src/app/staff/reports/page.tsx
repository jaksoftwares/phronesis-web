import type { Metadata } from 'next';
import { ReportsIndex } from '@/features/reports/report-files';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Reports', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="reports.view">
      <ReportsIndex />
    </RequirePermission>
  );
}
