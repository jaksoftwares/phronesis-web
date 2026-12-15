import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StaffClassEditor } from '@/features/classes/staff-classes';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Class', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StaffClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="classes.manage">
      <StaffClassEditor id={id} />
    </RequirePermission>
  );
}
