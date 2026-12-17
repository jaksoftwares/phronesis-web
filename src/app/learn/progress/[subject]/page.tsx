import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SubjectProgressView } from '@/features/learning/workspace';

export const metadata: Metadata = { title: 'Your progress', robots: { index: false } };

const CODE = /^[a-z][a-z0-9_]{1,59}$/;

export default async function SubjectProgressPage({
  params,
}: {
  params: Promise<{ subject: string }>;
}) {
  const { subject } = await params;
  if (!CODE.test(subject)) notFound();
  return <SubjectProgressView code={subject} />;
}
