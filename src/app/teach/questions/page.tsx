import type { Metadata } from 'next';
import { QuestionBank } from '@/features/assessments/question-bank';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'My questions', robots: { index: false } };

export default function MyQuestionsPage() {
  return (
    <RequirePermission permission="content.contribute">
      <QuestionBank mode="teacher" />
    </RequirePermission>
  );
}
