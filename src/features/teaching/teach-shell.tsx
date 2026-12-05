'use client';

import { ClipboardCheck, ClipboardList, GraduationCap, Library, ListChecks } from 'lucide-react';
import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import type { NavSection } from '@/lib/navigation';

const sections: readonly NavSection[] = [
  {
    items: [
      {
        label: 'Your application',
        href: '/teach',
        icon: ClipboardCheck,
        feature: 'teacher-applications',
      },
      {
        label: 'My resources',
        href: '/teach/resources',
        icon: Library,
        feature: 'contributions',
        permission: 'content.contribute',
      },
      {
        label: 'My questions',
        href: '/teach/questions',
        icon: ListChecks,
        feature: ['contributions', 'assessments'],
        permission: 'content.contribute',
      },
      {
        label: 'My learners',
        href: '/teach/learners',
        icon: GraduationCap,
        feature: 'learning',
        permission: 'teaching.learners',
      },
      {
        label: 'Assigned work',
        href: '/teach/work',
        icon: ClipboardList,
        feature: 'learning',
        permission: 'teaching.learners',
      },
    ],
  },
];

export function TeachShell({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="teach" surfaceLabel="Teacher Arena" sections={sections}>
      {children}
    </SignedInSurface>
  );
}
