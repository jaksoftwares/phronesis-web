import type { Metadata } from 'next';
import { SubjectBrowser } from '@/features/learning/subject-browser';

export const metadata: Metadata = { title: 'Subjects', robots: { index: false } };

export default function SubjectsPage() {
  return <SubjectBrowser />;
}
