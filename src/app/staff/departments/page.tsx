import type { Metadata } from 'next';
import { Departments } from '@/features/staff/departments';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Departments', robots: { index: false } };

export default function DepartmentsPage() {
  return (
    <RequirePermission permission="staff.manage">
      <Departments />
    </RequirePermission>
  );
}
