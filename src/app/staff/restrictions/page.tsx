import type { Metadata } from 'next';
import { RestrictionsList } from '@/features/safeguarding/staff-restrictions';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Restrictions', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="safeguarding.restrict">
      <RestrictionsList />
    </RequirePermission>
  );
}
