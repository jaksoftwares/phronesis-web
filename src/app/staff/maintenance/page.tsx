import type { Metadata } from 'next';
import { MaintenancePage } from '@/features/settings/platform-state';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Maintenance', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="admin.maintenance">
      <MaintenancePage />
    </RequirePermission>
  );
}
