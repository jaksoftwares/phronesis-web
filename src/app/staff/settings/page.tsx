import type { Metadata } from 'next';
import { PlatformSettings } from '@/features/settings/platform-settings';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Settings', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="admin.settings">
      <PlatformSettings />
    </RequirePermission>
  );
}
