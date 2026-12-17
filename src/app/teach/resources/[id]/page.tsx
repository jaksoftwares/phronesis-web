import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ResourceStudio } from '@/features/content/resource-studio';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Resource', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MyResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="content.contribute">
      <ResourceStudio mode="teacher" id={id} />
    </RequirePermission>
  );
}
