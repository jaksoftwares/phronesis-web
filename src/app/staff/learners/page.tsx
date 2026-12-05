import type { Metadata } from 'next';
import { LearnersList } from '@/features/learning/learners';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Learners', robots: { index: false } };

export default function LearnersPage() {
  return (
    <RequirePermission permission="learners.view_progress">
      <LearnersList />
    </RequirePermission>
  );
}
