'use client';

import { BookOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import type { NavSection } from '@/lib/navigation';

const sections: readonly NavSection[] = [
  {
    items: [{ label: 'Subjects', href: '/learn/subjects', icon: BookOpen, feature: 'subjects' }],
  },
];

/** The learner's area. Its pages arrive module by module (subjects first, Phase 4). */
export function LearnShell({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="learn" surfaceLabel="Learn" sections={sections}>
      {children}
    </SignedInSurface>
  );
}
