import type { Metadata } from 'next';
import { RequirePermission } from '@/features/staff/require-permission';
import { UserDetail } from '@/features/staff/user-detail';

export const metadata: Metadata = { title: 'User', robots: { index: false } };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequirePermission permission="users.view">
      <UserDetail id={id} />
    </RequirePermission>
  );
}
