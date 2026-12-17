import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AssignedLearnerProgress } from '@/features/learning/learners';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Learner progress', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AssignedLearnerPage({
  params,
}: {
  params: Promise<{ learnerId: string }>;
}) {
  const { learnerId } = await params;
  if (!ID.test(learnerId)) notFound();
  return (
    <RequirePermission permission="teaching.learners">
      <AssignedLearnerProgress learnerId={learnerId} />
    </RequirePermission>
  );
}
