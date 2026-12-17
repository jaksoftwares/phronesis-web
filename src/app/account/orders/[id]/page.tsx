import type { Metadata } from 'next';
import { MyOrder } from '@/features/commerce/my-orders';

export const metadata: Metadata = { title: 'Order', robots: { index: false } };

export default async function MyOrderPage({ params }: { params: Promise<{ id: string }> }) {
  return <MyOrder id={(await params).id} />;
}
