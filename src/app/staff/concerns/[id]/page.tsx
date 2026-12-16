import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConcernPage } from '@/features/safeguarding/staff-concerns';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Concern', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="safeguarding.concerns">
      <ConcernPage id={id} />
    </RequirePermission>
  );
}
