import type { Metadata } from 'next';
import { StoreProductEditor } from '@/features/store/staff-products';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'New product', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="store.manage">
      <StoreProductEditor />
    </RequirePermission>
  );
}
