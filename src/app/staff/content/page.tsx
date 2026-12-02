import type { Metadata } from 'next';
import { ResourcesList } from '@/features/content/resources-list';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Content', robots: { index: false } };

export default function ContentPage() {
  return (
    <RequirePermission permission="content.manage">
      <ResourcesList mode="staff" />
    </RequirePermission>
  );
}
