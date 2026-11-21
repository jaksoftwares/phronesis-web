'use client';

import { FileText, ShieldCheck, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import type { NavSection } from '@/lib/navigation';

const sections: readonly NavSection[] = [
  {
    items: [
      { label: 'Your account', href: '/account', icon: UserRound, exact: true },
      { label: 'Sign-in and security', href: '/account/security', icon: ShieldCheck },
      { label: 'Agreements', href: '/account/agreements', icon: FileText },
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
