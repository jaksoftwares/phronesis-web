import type { Metadata } from 'next';
import { QuestionBank } from '@/features/assessments/question-bank';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Question bank', robots: { index: false } };

export default function StaffQuestionsPage() {
  return (
    <RequirePermission permission="content.manage">
      <QuestionBank mode="staff" />
    </RequirePermission>
  );
}
