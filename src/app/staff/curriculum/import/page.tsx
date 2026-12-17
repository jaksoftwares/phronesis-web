import type { Metadata } from 'next';
import { CurriculumImport } from '@/features/staff/curriculum/curriculum-import';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = {
  title: 'Import and export the curriculum',
  robots: { index: false },
};

export default function CurriculumImportPage() {
  return (
    <RequirePermission permission="curriculum.manage">
      <CurriculumImport />
    </RequirePermission>
  );
}
