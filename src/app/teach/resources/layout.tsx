import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { isFeatureEnabled } from '@/lib/server-api';

/** Teachers' resources open once teacher contributions are released (D-030: active teachers only). */
export default async function TeacherResourcesLayout({ children }: { children: ReactNode }) {
  if (!(await isFeatureEnabled('contributions'))) notFound();
  return children;
}
