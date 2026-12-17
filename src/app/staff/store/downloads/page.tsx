import type { Metadata } from 'next';
import { StoreDownloads } from '@/features/store/staff-operations';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Downloads log', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="store.manage">
      <StoreDownloads />
    </RequirePermission>
  );
}
