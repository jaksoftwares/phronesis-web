import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AssessmentBuilder } from '@/features/assessments/assessment-builder';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Assessment', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MyAssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="content.contribute">
      <AssessmentBuilder mode="teacher" id={id} />
    </RequirePermission>
  );
}
