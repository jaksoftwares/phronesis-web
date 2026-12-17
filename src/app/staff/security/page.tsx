import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RequirePermission } from '@/features/staff/require-permission';
import { SecurityEvents } from '@/features/staff/security-events';

export const metadata: Metadata = { title: 'Security events', robots: { index: false } };

export default function SecurityEventsPage() {
  return (
    <RequirePermission permission="security.view_events">
      <Suspense>
        <SecurityEvents />
      </Suspense>
    </RequirePermission>
  );
}
