import type { Metadata } from 'next';
import { SecurityOverview } from '@/features/identity/security-overview';

export const metadata: Metadata = {
  title: 'Sign-in and security',
  robots: { index: false },
};

export default function SecurityPage() {
  return <SecurityOverview />;
}
