import type { Metadata } from 'next';
import { FeatureFlags } from '@/features/settings/platform-state';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Features', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="admin.feature_flags">
      <FeatureFlags />
    </RequirePermission>
  );
}
