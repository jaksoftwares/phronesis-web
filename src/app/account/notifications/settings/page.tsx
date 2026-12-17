import type { Metadata } from 'next';
import { NotificationSettings } from '@/features/notifications/notifications';

export const metadata: Metadata = { title: 'Notification settings', robots: { index: false } };

export default function Page() {
  return <NotificationSettings />;
}
