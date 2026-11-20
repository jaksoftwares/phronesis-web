import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthShell } from '@/components/layout/auth-shell';
import { Alert } from '@/components/ui/display';
import { RegisterForm } from '@/features/identity/register-form';
import { currentLegalDocument, isFeatureEnabled } from '@/lib/server-api';

export const metadata: Metadata = {
  title: 'Create your account',
  robots: { index: false },
};

/** Exists only once the learner and guardian module is released (feature "registration"). */
export default async function RegisterPage() {
  if (!(await isFeatureEnabled('registration'))) notFound();
  const [terms, privacy] = await Promise.all([
    currentLegalDocument('terms'),
    currentLegalDocument('privacy'),
  ]);

  return (
    <AuthShell
      title="Create your account"
      description="For learners and for the parents and guardians who support them."
    >
      {terms && privacy ? (
        <RegisterForm
          terms={{ version: Number(terms.version), title: terms.title }}
          privacy={{ version: Number(privacy.version), title: privacy.title }}
        />
      ) : (
        <Alert tone="info" title="Sign-up is not open yet">
          Please try again later.
        </Alert>
      )}
    </AuthShell>
  );
}
