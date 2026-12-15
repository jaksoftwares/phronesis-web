import type { Metadata } from 'next';
import { TeacherSessions } from '@/features/classes/teacher-sessions';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Sessions', robots: { index: false } };

export default function SessionsPage() {
  return (
    <RequirePermission permission="teaching.classes">
      <TeacherSessions />
    </RequirePermission>
  );
}
