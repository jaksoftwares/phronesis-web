'use client';

import { BookOpen, FileText, Library, ShieldCheck, UserRound, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import type { NavSection } from '@/lib/navigation';

const sections: readonly NavSection[] = [
  {
    items: [
      { label: 'Your account', href: '/account', icon: UserRound, exact: true },
      { label: 'Sign-in and security', href: '/account/security', icon: ShieldCheck },
      {
        label: 'Parents and guardians',
        href: '/account/guardians',
        icon: Users,
        permission: 'learner.guardians',
      },
      { label: 'Agreements', href: '/account/agreements', icon: FileText },
      {
        label: 'Subjects',
        href: '/learn/subjects',
        icon: BookOpen,
        feature: 'subjects',
        permission: 'learner.profile',
      },
      {
        label: 'Library',
        href: '/learn/library',
        icon: Library,
        feature: 'library',
        permission: 'learner.profile',
      },
    ],
  },
];

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="account" surfaceLabel="Account" sections={sections}>
      {children}
    </SignedInSurface>
  );
}
