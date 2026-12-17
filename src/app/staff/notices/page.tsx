import type { Metadata } from 'next';
import { NoticeWording } from '@/features/settings/notice-wording';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Notice wording', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="notifications.templates">
      <NoticeWording />
    </RequirePermission>
  );
}
