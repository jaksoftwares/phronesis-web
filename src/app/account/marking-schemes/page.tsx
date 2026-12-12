import type { Metadata } from 'next';
import { MySchemeRequests } from '@/features/store/purchases';

export const metadata: Metadata = { title: 'Marking schemes', robots: { index: false } };

export default function MarkingSchemesPage() {
  return <MySchemeRequests />;
}
