import type { Metadata } from 'next';
import { MyLearners } from '@/features/learning/learners';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'My learners', robots: { index: false } };

export default function MyLearnersPage() {
  return (
    <RequirePermission permission="teaching.learners">
      <MyLearners />
    </RequirePermission>
  );
}
