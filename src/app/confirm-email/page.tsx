import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { EmailChangeLink } from '@/features/identity/email-change-link';

export const metadata: Metadata = {
  title: 'Confirm your new email address',
  robots: { index: false },
  // The token is in the address: never send it to another site in a Referer header.
  referrer: 'no-referrer',
};

export default function ConfirmEmailPage() {
  return (
    <AuthShell title="Confirm your new email address">
      <Suspense>
        <EmailChangeLink action="confirm" />
      </Suspense>
    </AuthShell>
  );
}
