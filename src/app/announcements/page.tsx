import type { Metadata } from 'next';
import { MyAnnouncements } from '@/features/notifications/announcements';

export const metadata: Metadata = { title: 'Announcements', robots: { index: false } };

export default function Page() {
  return <MyAnnouncements />;
}
