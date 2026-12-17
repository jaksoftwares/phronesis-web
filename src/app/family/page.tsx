import type { Metadata } from 'next';
import { FamilyHome } from '@/features/people/family-home';

export const metadata: Metadata = { title: 'Your learners', robots: { index: false } };

export default function FamilyPage() {
  return <FamilyHome />;
}
