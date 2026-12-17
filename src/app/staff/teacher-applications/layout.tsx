import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { isFeatureEnabled } from '@/lib/server-api';

/** Teacher applications exist in the console only once the module is released. */
export default async function TeacherApplicationsLayout({ children }: { children: ReactNode }) {
  if (!(await isFeatureEnabled('teacher-applications'))) notFound();
  return children;
}
