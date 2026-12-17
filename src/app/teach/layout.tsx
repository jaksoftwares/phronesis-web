import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { TeachShell } from '@/features/teaching/teach-shell';
import { isFeatureEnabled } from '@/lib/server-api';

/** The Teacher Arena exists only once teacher applications are released; until then every page is a 404. */
export default async function TeachLayout({ children }: { children: ReactNode }) {
  if (!(await isFeatureEnabled('teacher-applications'))) notFound();
  return <TeachShell>{children}</TeachShell>;
}
