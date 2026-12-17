import type { Metadata } from 'next';
import { NewTicket } from '@/features/support/my-support';
import { pageFrom } from '@/features/support/support';

export const metadata: Metadata = { title: 'Ask for help', robots: { index: false } };

export default async function NewTicketPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  return <NewTicket page={pageFrom(typeof from === 'string' ? from : undefined)} />;
}
