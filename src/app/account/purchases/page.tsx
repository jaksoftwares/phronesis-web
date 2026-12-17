import type { Metadata } from 'next';
import { MyPurchases } from '@/features/store/purchases';

export const metadata: Metadata = { title: 'My papers', robots: { index: false } };

export default function PurchasesPage() {
  return <MyPurchases />;
}
