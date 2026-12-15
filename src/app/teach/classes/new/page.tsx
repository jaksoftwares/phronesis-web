import type { Metadata } from 'next';
import { TeacherClassEditor } from '@/features/classes/teacher-classes';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'New class', robots: { index: false } };

export default function NewClassPage() {
  return (
    <RequirePermission permission="teaching.classes">
      <TeacherClassEditor />
    </RequirePermission>
  );
}
