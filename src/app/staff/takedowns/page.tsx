import type { Metadata } from 'next';
import { Takedowns } from '@/features/safeguarding/staff-restrictions';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Takedowns', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="content.takedown">
      <Takedowns />
    </RequirePermission>
  );
}
