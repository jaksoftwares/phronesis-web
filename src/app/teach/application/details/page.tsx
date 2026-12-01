import type { Metadata } from 'next';
import { DetailsStep } from '@/features/teaching/details-step';

export const metadata: Metadata = { title: 'Your details', robots: { index: false } };

export default function TeacherDetailsPage() {
  return <DetailsStep />;
}
