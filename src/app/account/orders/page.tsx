import type { Metadata } from 'next';
import { MyOrders } from '@/features/commerce/my-orders';

export const metadata: Metadata = { title: 'Orders and payments', robots: { index: false } };

export default function MyOrdersPage() {
  return <MyOrders />;
}
