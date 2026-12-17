import type { Metadata } from 'next';
import { RequirePermission } from '@/features/staff/require-permission';
import { SupportQueue } from '@/features/support/staff-support';

export const metadata: Metadata = { title: 'Support', robots: { index: false } };

export default function StaffSupportPage() {
  return (
    <RequirePermission permission="support.tickets">
      <SupportQueue />
    </RequirePermission>
  );
}
