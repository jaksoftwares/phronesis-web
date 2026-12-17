import type { Metadata } from 'next';
import { MyWork } from '@/features/learning/assigned-work';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Assigned work', robots: { index: false } };

export default function AssignedWorkPage() {
  return (
    <RequirePermission permission="teaching.learners">
      <MyWork />
    </RequirePermission>
  );
}
