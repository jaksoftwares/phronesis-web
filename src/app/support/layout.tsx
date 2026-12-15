'use client';

import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import { ACCOUNT_SECTIONS } from '@/lib/account-sections';

export default function SupportLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="account" surfaceLabel="Account" sections={ACCOUNT_SECTIONS}>
      {children}
    </SignedInSurface>
  );
}
