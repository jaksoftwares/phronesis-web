import type { Metadata } from 'next';
import { StaffHome } from '@/features/staff/staff-home';

export const metadata: Metadata = { title: 'Staff Console', robots: { index: false } };

export default function StaffHomePage() {
  return <StaffHome />;
}
