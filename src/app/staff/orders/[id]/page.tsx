import type { Metadata } from 'next';
import { OrderDetail } from '@/features/commerce/orders';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Order', robots: { index: false } };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequirePermission permission="orders.view">
      <OrderDetail id={id} />
    </RequirePermission>
  );
}
