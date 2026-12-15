import type { Metadata } from 'next';
import { StaffEarnings } from '@/features/classes/staff-earnings';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Teacher earnings', robots: { index: false } };

export default function StaffEarningsPage() {
  return (
    <RequirePermission permission="earnings.manage">
      <StaffEarnings />
    </RequirePermission>
  );
}
