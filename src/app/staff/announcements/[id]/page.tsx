import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StaffAnnouncement } from '@/features/notifications/staff-announcements';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Announcement', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="announcements.manage">
      <StaffAnnouncement id={id} />
    </RequirePermission>
  );
}
