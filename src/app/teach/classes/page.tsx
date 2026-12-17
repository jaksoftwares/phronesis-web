import type { Metadata } from 'next';
import { TeacherClasses } from '@/features/classes/teacher-classes';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'My classes', robots: { index: false } };

export default function MyClassesPage() {
  return (
    <RequirePermission permission="teaching.classes">
      <TeacherClasses />
    </RequirePermission>
  );
}
