import type { Metadata } from 'next';
import { LegalPublishing } from '@/features/staff/legal-publishing';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Legal documents', robots: { index: false } };

export default function LegalDocumentsPage() {
  return (
    <RequirePermission permission="legal.publish">
      <LegalPublishing />
    </RequirePermission>
  );
}
