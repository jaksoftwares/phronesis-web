import type { Metadata } from 'next';
import { StaffClassEditor } from '@/features/classes/staff-classes';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'New class', robots: { index: false } };

export default function NewStaffClassPage() {
  return (
    <RequirePermission permission="classes.manage">
      <StaffClassEditor />
    </RequirePermission>
  );
}
