import type { Metadata } from 'next';
import { GradingQueue } from '@/features/assessments/grading';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Marking', robots: { index: false } };

export default function GradingPage() {
  return (
    <RequirePermission permission="assessments.grade">
      <GradingQueue />
    </RequirePermission>
  );
}
