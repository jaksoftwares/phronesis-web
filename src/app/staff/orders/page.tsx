import type { Metadata } from 'next';
import { OrdersList } from '@/features/commerce/orders';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Orders', robots: { index: false } };

export default function OrdersPage() {
  return (
    <RequirePermission permission="orders.view">
      <OrdersList />
    </RequirePermission>
  );
}
