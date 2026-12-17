import type { Metadata } from 'next';
import { RequirePermission } from '@/features/staff/require-permission';
import { ApplicationReview } from '@/features/staff/teacher-review/application-review';

export const metadata: Metadata = { title: 'Teacher application', robots: { index: false } };

export default async function TeacherApplicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RequirePermission permission="teachers.review">
      <ApplicationReview id={id} />
    </RequirePermission>
  );
}
