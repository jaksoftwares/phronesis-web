import type { Metadata } from 'next';
import { Coverage } from '@/features/reports/national';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Teacher coverage', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="reports.view">
      <Coverage />
    </RequirePermission>
  );
}
