import type { Metadata } from 'next';
import { StoreProductsList } from '@/features/store/staff-products';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Store products', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="store.manage">
      <StoreProductsList />
    </RequirePermission>
  );
}
