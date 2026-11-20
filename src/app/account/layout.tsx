'use client';

import { UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import type { NavSection } from '@/lib/navigation';

const sections: readonly NavSection[] = [
  { items: [{ label: 'Your account', href: '/account', icon: UserRound }] },
];

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="account" surfaceLabel="Account" sections={sections}>
      {children}
    </SignedInSurface>
  );
}
