import type { Metadata } from 'next';
import { ServiceLevels } from '@/features/reports/national';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Service levels', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="reports.view">
      <ServiceLevels />
    </RequirePermission>
  );
}
