import type { Metadata } from 'next';
import { PaymentsQueue } from '@/features/commerce/payments';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Payments to check', robots: { index: false } };

export default function PaymentsPage() {
  return (
    <RequirePermission permission="payments.confirm">
      <PaymentsQueue />
    </RequirePermission>
  );
}
