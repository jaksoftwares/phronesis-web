import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuditLog } from '@/features/audit/audit-log';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Audit trail', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="audit.view">
      <Suspense>
        <AuditLog />
      </Suspense>
    </RequirePermission>
  );
}
