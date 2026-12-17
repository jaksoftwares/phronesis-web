import type { Metadata } from 'next';
import { NewAnnouncement } from '@/features/notifications/staff-announcements';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'New announcement', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="announcements.manage">
      <NewAnnouncement />
    </RequirePermission>
  );
}
