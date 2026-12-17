import type { Metadata } from 'next';
import { ContentReviewQueue } from '@/features/content/content-review';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Content review', robots: { index: false } };

export default function ContentReviewPage() {
  return (
    <RequirePermission permission="content.review">
      <ContentReviewQueue />
    </RequirePermission>
  );
}
