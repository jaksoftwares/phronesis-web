import type { Metadata } from 'next';
import { RetentionPage } from '@/features/settings/platform-state';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Keeping records', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="admin.retention">
      <RetentionPage />
    </RequirePermission>
  );
}
