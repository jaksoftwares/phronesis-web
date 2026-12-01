'use client';

import { AuthShell } from '@/components/layout/auth-shell';
import type { ProfileKind } from '@/lib/session/permissions';
import { useSessionActions } from '@/lib/session/session-provider';
import { GuardianDetailsForm, LearnerDetailsForm } from './details-forms';

/**
 * New learners and guardians give their details before anything else (after accepting the terms).
 * People with both roles are asked for each in turn; saving reloads the session, which moves them on.
 */
export function OnboardingGate({ needed }: { needed: readonly ProfileKind[] }) {
  const { reload } = useSessionActions();
  const next = needed[0];

  return next === 'learner' ? (
    <AuthShell
      title="Tell us about your studies"
      description="So we can show you the right grade and subjects."
    >
      <LearnerDetailsForm submitLabel="Save and continue" onSaved={() => void reload()} />
    </AuthShell>
  ) : (
    <AuthShell
      title="A few details about you"
      description="So we can reach you about your children's learning and payments."
    >
      <GuardianDetailsForm submitLabel="Save and continue" onSaved={() => void reload()} />
    </AuthShell>
  );
}
