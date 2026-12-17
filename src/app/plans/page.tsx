import type { Metadata } from 'next';
import { PlanCatalogue } from '@/features/commerce/buy';

export const metadata: Metadata = { title: 'Plans', robots: { index: false } };

export default function PlansPage() {
  return <PlanCatalogue />;
}
