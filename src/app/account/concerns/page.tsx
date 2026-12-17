import type { Metadata } from 'next';
import { MySafety } from '@/features/safeguarding/my-safety';

export const metadata: Metadata = { title: 'Safety', robots: { index: false } };

export default function Page() {
  return <MySafety />;
}
