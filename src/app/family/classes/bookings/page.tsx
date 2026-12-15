import type { Metadata } from 'next';
import { MyClassSchedule } from '@/features/classes/my-classes';

export const metadata: Metadata = { title: 'Booked classes', robots: { index: false } };

export default function FamilySchedulePage() {
  return <MyClassSchedule area="family" />;
}
