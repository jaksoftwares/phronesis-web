import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuditEntryPage } from '@/features/audit/audit-log';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Audit entry', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="audit.view">
      <AuditEntryPage id={id} />
    </RequirePermission>
  );
}
