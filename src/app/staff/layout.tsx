'use client';

import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import { STAFF_SECTIONS } from '@/lib/staff-sections';

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="staff" surfaceLabel="Staff Console" sections={STAFF_SECTIONS}>
      {children}
    </SignedInSurface>
  );
}
