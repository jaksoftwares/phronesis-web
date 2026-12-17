import type { Metadata } from 'next';
import { RequirePermission } from '@/features/staff/require-permission';
import { StaffTeam } from '@/features/staff/staff-team';

export const metadata: Metadata = { title: 'Staff and invitations', robots: { index: false } };

export default function TeamPage() {
  return (
    <RequirePermission permission="staff.manage">
      <StaffTeam />
    </RequirePermission>
  );
}
