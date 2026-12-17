import type { Metadata } from 'next';
import { DocumentsStep } from '@/features/teaching/documents-step';

export const metadata: Metadata = { title: 'Your documents', robots: { index: false } };

export default function TeacherDocumentsPage() {
  return <DocumentsStep />;
}
