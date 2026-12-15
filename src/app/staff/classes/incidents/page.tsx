import type { Metadata } from 'next';
import { ClassIncidents } from '@/features/classes/staff-incidents';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Class incidents', robots: { index: false } };

export default function ClassIncidentsPage() {
  return (
    <RequirePermission permission="safeguarding.incidents">
      <ClassIncidents />
    </RequirePermission>
  );
}
