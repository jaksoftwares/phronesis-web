import type { Metadata } from 'next';
import { ApplicationOverview } from '@/features/teaching/application-overview';

export const metadata: Metadata = { title: 'Your application to teach', robots: { index: false } };

export default function TeachPage() {
  return <ApplicationOverview />;
}
