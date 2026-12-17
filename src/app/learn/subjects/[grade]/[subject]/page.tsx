import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SubjectOutlineView } from '@/features/learning/subject-outline';

export const metadata: Metadata = { title: 'Subject', robots: { index: false } };

export default async function SubjectPage({
  params,
}: {
  params: Promise<{ grade: string; subject: string }>;
}) {
  const { grade, subject } = await params;
  if (!/^\d{1,2}$/.test(grade) || !/^[a-z][a-z0-9_]{1,59}$/.test(subject)) notFound();
  return <SubjectOutlineView grade={Number(grade)} code={subject} />;
}
