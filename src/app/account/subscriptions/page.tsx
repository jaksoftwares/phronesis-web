import type { Metadata } from 'next';
import { MySubscriptions } from '@/features/commerce/my-subscriptions';

export const metadata: Metadata = { title: 'Subscriptions', robots: { index: false } };

export default function MySubscriptionsPage() {
  return <MySubscriptions />;
}
