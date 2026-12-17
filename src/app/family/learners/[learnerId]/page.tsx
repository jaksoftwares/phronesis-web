import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LinkedLearnerProgress } from '@/features/learning/learners';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Progress', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LinkedLearnerProgressPage({
  params,
}: {
  params: Promise<{ learnerId: string }>;
}) {
  const { learnerId } = await params;
  if (!ID.test(learnerId)) notFound();
  return (
    <RequirePermission permission="guardian.progress">
      <LinkedLearnerProgress learnerId={learnerId} />
    </RequirePermission>
  );
}
