import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RequirePermission } from '@/features/staff/require-permission';
import { SupportTicketPage } from '@/features/support/staff-support';

export const metadata: Metadata = { title: 'Support request', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StaffTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="support.tickets">
      <SupportTicketPage id={id} />
    </RequirePermission>
  );
}
