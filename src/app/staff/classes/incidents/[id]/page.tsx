import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ClassIncident } from '@/features/classes/staff-incidents';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Class incident', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ClassIncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="safeguarding.incidents">
      <ClassIncident id={id} />
    </RequirePermission>
  );
}
