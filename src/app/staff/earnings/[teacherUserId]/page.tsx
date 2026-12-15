import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StaffTeacherEarnings } from '@/features/classes/staff-earnings';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Teacher earnings', robots: { index: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StaffTeacherEarningsPage({
  params,
}: {
  params: Promise<{ teacherUserId: string }>;
}) {
  const { teacherUserId } = await params;
  if (!ID.test(teacherUserId)) notFound();
  return (
    <RequirePermission permission="earnings.manage">
      <StaffTeacherEarnings teacherUserId={teacherUserId} />
    </RequirePermission>
  );
}
