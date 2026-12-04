import type { Metadata } from 'next';
import { QuestionEditor } from '@/features/assessments/question-editor';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'New question', robots: { index: false } };

export default function MyNewQuestionPage() {
  return (
    <RequirePermission permission="content.contribute">
      <QuestionEditor mode="teacher" />
    </RequirePermission>
  );
}
