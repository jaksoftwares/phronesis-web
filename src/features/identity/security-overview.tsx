'use client';

import { PageHeader } from '@/components/layout/app-shell';
import { ChangePasswordCard } from './change-password-card';
import { DevicesCard } from './devices-card';
import { TwoStepCard } from './two-step-card';

/** Password, two-step verification and signed-in devices. */
export function SecurityOverview() {
  return (
    <>
      <PageHeader
        title="Sign-in and security"
        description="Your password, two-step verification and the devices you're signed in on."
      />
      <div className="flex flex-col gap-6">
        <ChangePasswordCard />
        <TwoStepCard />
        <DevicesCard />
      </div>
    </>
  );
}
