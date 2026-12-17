import type { Metadata } from 'next';
import { ClassCatalogue } from '@/features/classes/class-discovery';

export const metadata: Metadata = { title: 'Classes', robots: { index: false } };

export default function LearnClassesPage() {
  return <ClassCatalogue area="learn" />;
}
