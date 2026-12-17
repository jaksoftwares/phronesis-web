import type { Metadata } from 'next';
import { PlanEditor } from '@/features/commerce/plans';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'New plan', robots: { index: false } };

export default function NewPlanPage() {
  return (
    <RequirePermission permission="plans.manage">
      <PlanEditor />
    </RequirePermission>
  );
}
