import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { SignInForm } from '@/features/identity/sign-in-form';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false },
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in"
      description="Learners, families, teachers and staff all sign in here."
    >
      {/* useSearchParams (the ?next= return path) needs a Suspense boundary. */}
      <Suspense>
        <SignInForm />
      </Suspense>
    </AuthShell>
  );
}
