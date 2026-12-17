import type { Metadata } from 'next';
import { TeacherAvailability } from '@/features/classes/teacher-availability';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Availability', robots: { index: false } };

export default function AvailabilityPage() {
  return (
    <RequirePermission permission="teaching.classes">
      <TeacherAvailability />
    </RequirePermission>
  );
}
