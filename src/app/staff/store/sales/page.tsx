import type { Metadata } from 'next';
import { StoreSales } from '@/features/store/staff-operations';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Store sales', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="store.manage">
      <StoreSales />
    </RequirePermission>
  );
}
