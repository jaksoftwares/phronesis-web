import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlanEditor } from '@/features/commerce/plans';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Plan', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="plans.manage">
      <PlanEditor id={id} />
    </RequirePermission>
  );
}
