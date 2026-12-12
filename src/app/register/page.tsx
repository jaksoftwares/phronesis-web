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

/**
 * Exists only once the learner and guardian module is released (feature "registration"). Teachers can
 * sign up too once teacher applications are released; `?as=teacher` (from Apply to teach) preselects it.
 */
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ as?: string | string[] }>;
}) {
  if (!(await isFeatureEnabled('registration'))) notFound();
  const [terms, privacy, teachersOpen, buyersOpen, params] = await Promise.all([
    currentLegalDocument('terms'),
    currentLegalDocument('privacy'),
    isFeatureEnabled('teacher-applications'),
    isFeatureEnabled('exam-store'),
    searchParams,
  ]);
  const asTeacher = teachersOpen && params.as === 'teacher';
  const asBuyer = buyersOpen && params.as === 'buyer';

  return (
    <AuthShell
      title={asTeacher ? 'Create your teacher account' : 'Create your account'}
      description={
        asTeacher
          ? 'Then fill in your application to teach. Nothing is sent to our reviewers until you submit it.'
          : asBuyer
            ? 'To buy exam papers and marking schemes. Once you confirm your email, you can check out.'
            : teachersOpen
              ? 'For learners, the parents and guardians who support them, and teachers applying to teach.'
              : 'For learners and for the parents and guardians who support them.'
      }
    >
      {terms && privacy ? (
        <RegisterForm
          terms={{ version: Number(terms.version), title: terms.title }}
          privacy={{ version: Number(privacy.version), title: privacy.title }}
          teachersOpen={teachersOpen}
          buyersOpen={buyersOpen}
          initialAccountType={asTeacher ? 'Teacher' : asBuyer ? 'Buyer' : undefined}
        />
      ) : (
        <Alert tone="info" title="Sign-up is not open yet">
          Please try again later.
        </Alert>
      )}
    </AuthShell>
  );
}
