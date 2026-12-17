import type { Metadata } from 'next';
import { MyProgress } from '@/features/learning/workspace';

export const metadata: Metadata = { title: 'Your progress', robots: { index: false } };

export default function ProgressPage() {
  return <MyProgress />;
}
