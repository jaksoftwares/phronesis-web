'use client';

import { BookOpen, Library } from 'lucide-react';
import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import type { NavSection } from '@/lib/navigation';

const sections: readonly NavSection[] = [
  {
    items: [
      { label: 'Subjects', href: '/learn/subjects', icon: BookOpen, feature: 'subjects' },
      { label: 'Library', href: '/learn/library', icon: Library, feature: 'library' },
    ],
  },
];

/** The learner's area: subjects (Phase 4) and the library (Phase 5), each shown once its module is released. */
export function LearnShell({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="learn" surfaceLabel="Learn" sections={sections}>
      {children}
    </SignedInSurface>
  );
}
