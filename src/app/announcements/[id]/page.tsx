import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MyAnnouncement } from '@/features/notifications/announcements';

export const metadata: Metadata = { title: 'Announcement', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return <MyAnnouncement id={id} />;
}
