import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ClassDetail } from '@/features/classes/class-discovery';

export const metadata: Metadata = { title: 'Class', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FamilyClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return <ClassDetail id={id} area="family" />;
}
