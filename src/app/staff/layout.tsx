import type { ReactNode } from 'react';
import { StaffShell } from '@/features/staff/staff-shell';

/** A server layout, so a released-module check below it can answer with a real 404. */
export default function StaffLayout({ children }: { children: ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
