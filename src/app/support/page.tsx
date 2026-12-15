import type { Metadata } from 'next';
import { MySupport } from '@/features/support/my-support';

export const metadata: Metadata = { title: 'Help', robots: { index: false } };

export default function SupportPage() {
  return <MySupport />;
}
