import type { Metadata } from 'next';
import { OrganisationSettings } from '@/features/settings/platform-settings';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Organisation details', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="admin.settings">
      <OrganisationSettings />
    </RequirePermission>
  );
}
