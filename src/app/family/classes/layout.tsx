import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { isFeatureEnabled } from '@/lib/server-api';

/** Live classes open once the classes module is released. */
export default async function FamilyClassesLayout({ children }: { children: ReactNode }) {
  if (!(await isFeatureEnabled('classes'))) notFound();
  return children;
}
