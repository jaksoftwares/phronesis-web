import type { Metadata } from 'next';
import { MyClassSchedule } from '@/features/classes/my-classes';

export const metadata: Metadata = { title: 'My schedule', robots: { index: false } };

export default function LearnSchedulePage() {
  return <MyClassSchedule area="learn" />;
}
