import type { Metadata } from 'next';
import { TeacherBookings } from '@/features/classes/teacher-bookings';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Bookings', robots: { index: false } };

export default function BookingsPage() {
  return (
    <RequirePermission permission="teaching.classes">
      <TeacherBookings />
    </RequirePermission>
  );
}
