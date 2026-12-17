'use client';

import {
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Inbox,
  Library,
  ListChecks,
  Presentation,
  Wallet,
} from 'lucide-react';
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
  {
    title: 'Classes',
    items: [
      {
        label: 'Sessions',
        href: '/teach/classes/sessions',
        icon: CalendarDays,
        feature: 'classes',
        permission: 'teaching.classes',
      },
      {
        label: 'Bookings',
        href: '/teach/classes/bookings',
        icon: Inbox,
        feature: 'classes',
        permission: 'teaching.classes',
      },
      {
        label: 'My classes',
        href: '/teach/classes',
        // Sessions, bookings and availability live under this address too.
        exact: true,
        icon: Presentation,
        feature: 'classes',
        permission: 'teaching.classes',
      },
      {
        label: 'Availability',
        href: '/teach/classes/availability',
        icon: CalendarClock,
        feature: 'classes',
        permission: 'teaching.classes',
      },
      {
        label: 'Earnings',
        href: '/teach/earnings',
        icon: Wallet,
        feature: 'classes',
        permission: 'teaching.classes',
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
