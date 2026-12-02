import type { Metadata } from 'next';
import { ResourcesList } from '@/features/content/resources-list';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'My resources', robots: { index: false } };

export default function MyResourcesPage() {
  return (
    <RequirePermission permission="content.contribute">
      <ResourcesList mode="teacher" />
    </RequirePermission>
  );
}
