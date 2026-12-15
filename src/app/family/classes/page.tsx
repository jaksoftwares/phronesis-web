import type { Metadata } from 'next';
import { ClassCatalogue } from '@/features/classes/class-discovery';

export const metadata: Metadata = { title: 'Classes', robots: { index: false } };

export default function FamilyClassesPage() {
  return <ClassCatalogue area="family" />;
}
