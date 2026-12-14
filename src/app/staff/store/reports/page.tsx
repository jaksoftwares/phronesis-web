import type { Metadata } from 'next';
import { StoreReports } from '@/features/store/staff-operations';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Store reports', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="store.manage">
      <StoreReports />
    </RequirePermission>
  );
}
