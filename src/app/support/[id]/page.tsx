import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MyTicketPage } from '@/features/support/my-support';

export const metadata: Metadata = { title: 'Your request', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return <MyTicketPage id={id} />;
}
