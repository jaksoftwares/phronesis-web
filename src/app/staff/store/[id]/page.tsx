import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StoreProductEditor } from '@/features/store/staff-products';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Store product', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StoreProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="store.manage">
      <StoreProductEditor id={id} />
    </RequirePermission>
  );
}
