import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LearnerDetail } from '@/features/learning/learners';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Learner', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LearnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="learners.view_progress">
      <LearnerDetail id={id} />
    </RequirePermission>
  );
}
