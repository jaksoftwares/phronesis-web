import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { isFeatureEnabled } from '@/lib/server-api';

/** Class pages open in the Staff Console once the classes module is released. */
export default async function StaffEarningsLayout({ children }: { children: ReactNode }) {
  if (!(await isFeatureEnabled('classes'))) notFound();
  return children;
}
