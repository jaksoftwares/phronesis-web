import type { Metadata } from 'next';
import { MyGuardians } from '@/features/people/my-guardians';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Parents and guardians', robots: { index: false } };

export default function GuardiansPage() {
  return (
    <RequirePermission permission="learner.guardians">
      <MyGuardians />
    </RequirePermission>
  );
}
