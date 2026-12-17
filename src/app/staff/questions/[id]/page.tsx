import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { QuestionEditor } from '@/features/assessments/question-editor';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Question', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StaffQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="content.manage">
      <QuestionEditor mode="staff" id={id} />
    </RequirePermission>
  );
}
