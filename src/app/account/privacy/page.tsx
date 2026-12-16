import type { Metadata } from 'next';
import { MyPrivacy } from '@/features/privacy/my-privacy';

export const metadata: Metadata = { title: 'Your data', robots: { index: false } };

export default function Page() {
  return <MyPrivacy />;
}
