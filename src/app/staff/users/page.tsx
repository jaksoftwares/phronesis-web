import type { Metadata } from 'next';
import { RequirePermission } from '@/features/staff/require-permission';
import { UsersList } from '@/features/staff/users-list';

export const metadata: Metadata = { title: 'Users', robots: { index: false } };

export default function UsersPage() {
  return (
    <RequirePermission permission="users.view">
      <UsersList />
    </RequirePermission>
  );
}
