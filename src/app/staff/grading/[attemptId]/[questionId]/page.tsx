import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GradeAnswer } from '@/features/assessments/grading';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Marking', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function GradeAnswerPage({
  params,
}: {
  params: Promise<{ attemptId: string; questionId: string }>;
}) {
  const { attemptId, questionId } = await params;
  if (!ID.test(attemptId) || !ID.test(questionId)) notFound();
  return (
    <RequirePermission permission="assessments.grade">
      <GradeAnswer attemptId={attemptId} questionId={questionId} />
    </RequirePermission>
  );
}
