import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { OutlineEditor } from '@/features/staff/curriculum/outline-editor';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Curriculum outline', robots: { index: false } };

export default async function OutlinePage({
  params,
}: {
  params: Promise<{ grade: string; subject: string }>;
}) {
  const { grade, subject } = await params;
  if (!/^\d{1,2}$/.test(grade) || !/^[a-z][a-z0-9_]{1,59}$/.test(subject)) notFound();
  return (
    <RequirePermission permission="curriculum.manage">
      <OutlineEditor grade={Number(grade)} code={subject} />
    </RequirePermission>
  );
}
