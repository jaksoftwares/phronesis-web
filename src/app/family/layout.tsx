'use client';

import { Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import type { NavSection } from '@/lib/navigation';

const sections: readonly NavSection[] = [
  { items: [{ label: 'Your learners', href: '/family', icon: Users, exact: true }] },
];

export default function FamilyLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="family" surfaceLabel="Family" sections={sections}>
      {children}
    </SignedInSurface>
  );
}
