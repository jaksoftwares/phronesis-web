import type { Metadata } from 'next';
import { StoreCart } from '@/features/store/cart';

export const metadata: Metadata = { title: 'Your cart', robots: { index: false } };

export default function CartPage() {
  return <StoreCart />;
}
