import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TeacherBooking } from '@/features/classes/teacher-bookings';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Booking', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return (
    <RequirePermission permission="teaching.classes">
      <TeacherBooking id={id} />
    </RequirePermission>
  );
}
