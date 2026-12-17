import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AttemptPlayer } from '@/features/learning/attempt-player';

export const metadata: Metadata = { title: 'Assessment', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return <AttemptPlayer id={id} />;
}
