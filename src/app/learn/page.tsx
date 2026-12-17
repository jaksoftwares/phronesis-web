import type { Metadata } from 'next';
import { Dashboard } from '@/features/learning/workspace';

export const metadata: Metadata = { title: 'Your learning', robots: { index: false } };

export default function LearnHomePage() {
  return <Dashboard />;
}
