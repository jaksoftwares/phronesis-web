import type { Metadata } from 'next';
import { MyRestrictions } from '@/features/safeguarding/my-safety';

export const metadata: Metadata = { title: 'Restrictions', robots: { index: false } };

export default function Page() {
  return <MyRestrictions />;
}
