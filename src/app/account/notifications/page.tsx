import type { Metadata } from 'next';
import { NotificationCentre } from '@/features/notifications/notifications';

export const metadata: Metadata = { title: 'Notifications', robots: { index: false } };

export default function Page() {
  return <NotificationCentre />;
}
