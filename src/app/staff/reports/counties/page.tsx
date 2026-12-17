import type { Metadata } from 'next';
import { Counties } from '@/features/reports/national';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'By county', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="reports.view">
      <Counties />
    </RequirePermission>
  );
}
