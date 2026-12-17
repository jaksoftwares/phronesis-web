import type { Metadata } from 'next';
import { StaffClasses } from '@/features/classes/staff-classes';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Classes', robots: { index: false } };

export default function StaffClassesPage() {
  return (
    <RequirePermission permission="classes.manage">
      <StaffClasses />
    </RequirePermission>
  );
}
