import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LibraryResourceView } from '@/features/learning/library';

export const metadata: Metadata = { title: 'Library', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LibraryResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return <LibraryResourceView id={id} />;
}
