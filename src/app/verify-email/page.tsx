import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { VerifyEmail } from '@/features/identity/verify-email';

export const metadata: Metadata = {
  title: 'Confirm your email address',
  robots: { index: false },
  // The token is in the address: never send it to another site in a Referer header.
  referrer: 'no-referrer',
};

export default function VerifyEmailPage() {
  return (
    <AuthShell title="Confirm your email address">
      <Suspense>
        <VerifyEmail />
      </Suspense>
    </AuthShell>
  );
}
