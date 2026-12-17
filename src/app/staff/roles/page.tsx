import type { Metadata } from 'next';
import { RequirePermission } from '@/features/staff/require-permission';
import { RolesOverview } from '@/features/staff/roles-overview';

export const metadata: Metadata = { title: 'Roles and permissions', robots: { index: false } };

export default function RolesPage() {
  return (
    <RequirePermission permission="roles.view">
      <RolesOverview />
    </RequirePermission>
  );
}
