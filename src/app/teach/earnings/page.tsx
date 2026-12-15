import type { Metadata } from 'next';
import { TeacherEarnings } from '@/features/classes/teacher-earnings';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Earnings', robots: { index: false } };

export default function EarningsPage() {
  return (
    <RequirePermission permission="teaching.classes">
      <TeacherEarnings />
    </RequirePermission>
  );
}
