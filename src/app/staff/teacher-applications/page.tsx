import type { Metadata } from 'next';
import { RequirePermission } from '@/features/staff/require-permission';
import { ApplicationsQueue } from '@/features/staff/teacher-review/applications-queue';

export const metadata: Metadata = { title: 'Teacher applications', robots: { index: false } };

export default function TeacherApplicationsPage() {
  return (
    <RequirePermission permission="teachers.review">
      <ApplicationsQueue />
    </RequirePermission>
  );
}
