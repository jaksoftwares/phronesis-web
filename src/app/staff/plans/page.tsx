import type { Metadata } from 'next';
import { PlansList } from '@/features/commerce/plans';
import { RequirePermission } from '@/features/staff/require-permission';

export const metadata: Metadata = { title: 'Plans', robots: { index: false } };

export default function PlansPage() {
  return (
    <RequirePermission permission="plans.manage">
      <PlansList />
    </RequirePermission>
  );
}
