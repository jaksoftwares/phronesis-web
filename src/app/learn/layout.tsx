import type { ReactNode } from 'react';
import { LearnShell } from '@/features/learning/learn-shell';

/** Server layout, so unreleased pages below it answer with a real 404 (checked in the proxy). */
export default function LearnLayout({ children }: { children: ReactNode }) {
  return <LearnShell>{children}</LearnShell>;
}
