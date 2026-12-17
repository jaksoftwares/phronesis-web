import type { Metadata } from 'next';
import { CurriculumOverview } from '@/features/staff/curriculum/curriculum-overview';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Curriculum', robots: { index: false } };

export default function CurriculumPage() {
  return (
    <RequirePermission permission="curriculum.manage">
      <CurriculumOverview />
    </RequirePermission>
  );
}
