import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MyClassBooking } from '@/features/classes/my-classes';

export const metadata: Metadata = { title: 'Booked class', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FamilyBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return <MyClassBooking id={id} area="family" />;
}
