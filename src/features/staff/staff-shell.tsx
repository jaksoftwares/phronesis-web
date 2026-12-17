'use client';

import type { ReactNode } from 'react';
import { SignedInSurface } from '@/features/identity/signed-in-surface';
import { MaintenanceReminder } from '@/features/platform/maintenance-reminder';
import { STAFF_SECTIONS } from '@/lib/staff-sections';

/** The Staff Console frame: sign-in, two-step and permission checks, and its navigation. */
export function StaffShell({ children }: { children: ReactNode }) {
  return (
    <SignedInSurface surface="staff" surfaceLabel="Staff Console" sections={STAFF_SECTIONS}>
      <MaintenanceReminder />
      {children}
    </SignedInSurface>
  );
}
