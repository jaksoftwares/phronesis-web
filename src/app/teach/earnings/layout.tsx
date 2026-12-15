import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { isFeatureEnabled } from '@/lib/server-api';

/** Classes open to teachers once the classes module is released. */
export default async function TeachEarningsLayout({ children }: { children: ReactNode }) {
  if (!(await isFeatureEnabled('classes'))) notFound();
  return children;
}
