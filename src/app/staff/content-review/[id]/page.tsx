import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContentReview } from '@/features/content/content-review';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Review a resource', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReviewResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="content.review">
      <ContentReview id={id} />
    </RequirePermission>
  );
}
