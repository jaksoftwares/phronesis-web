import type { Metadata } from 'next';
import { Reconciliation } from '@/features/commerce/reconciliation';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Reconciliation', robots: { index: false } };

export default function ReconciliationPage() {
  return (
    <RequirePermission permission="finance.reports">
      <Reconciliation />
    </RequirePermission>
  );
}
