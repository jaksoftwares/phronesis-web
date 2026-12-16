import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConcernsQueue } from '@/features/safeguarding/staff-concerns';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Concerns', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="safeguarding.concerns">
      <Suspense>
        <ConcernsQueue />
      </Suspense>
    </RequirePermission>
  );
}
