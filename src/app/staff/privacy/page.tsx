import type { Metadata } from 'next';
import { DataRequests } from '@/features/privacy/staff-privacy';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Data requests', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="privacy.requests">
      <DataRequests />
    </RequirePermission>
  );
}
