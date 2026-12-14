import type { Metadata } from 'next';
import { MarkingSchemeQueue } from '@/features/store/staff-operations';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Marking-scheme requests', robots: { index: false } };

export default function Page() {
  return (
    <RequirePermission permission="store.marking_schemes">
      <MarkingSchemeQueue />
    </RequirePermission>
  );
}
