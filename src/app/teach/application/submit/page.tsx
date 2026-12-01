import type { Metadata } from 'next';
import { SubmitStep } from '@/features/teaching/submit-step';

export const metadata: Metadata = { title: 'Review and submit', robots: { index: false } };

export default function TeacherSubmitPage() {
  return <SubmitStep />;
}
