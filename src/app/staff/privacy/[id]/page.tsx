import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DataRequestPage } from '@/features/privacy/staff-privacy';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Data request', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="privacy.requests">
      <DataRequestPage id={id} />
    </RequirePermission>
  );
}
