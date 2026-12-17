import type { Metadata } from 'next';
import { StaffAnnouncements } from '@/features/notifications/staff-announcements';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Announcements', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="announcements.manage">
      <StaffAnnouncements />
    </RequirePermission>
  );
}
