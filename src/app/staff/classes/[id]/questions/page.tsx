import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ClassQuestions } from '@/features/classes/class-questions';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Class questions', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StaffClassQuestionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="classes.questions">
      <ClassQuestions id={id} area="staff" />
    </RequirePermission>
  );
}
