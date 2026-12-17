import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NoticeEditor } from '@/features/settings/notice-wording';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Notice wording', robots: { index: false } };

const CODE = /^[a-z0-9_.]{1,100}$/;

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!CODE.test(code)) notFound();
  return (
    <RequirePermission permission="notifications.templates">
      <NoticeEditor code={code} />
    </RequirePermission>
  );
}
