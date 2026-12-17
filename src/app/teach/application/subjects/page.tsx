import type { Metadata } from 'next';
import { SubjectsStep } from '@/features/teaching/subjects-step';

export const metadata: Metadata = { title: 'What you teach', robots: { index: false } };

export default function TeacherSubjectsPage() {
  return <SubjectsStep />;
}
