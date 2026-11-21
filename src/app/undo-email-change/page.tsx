import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { EmailChangeLink } from '@/features/identity/email-change-link';

export const metadata: Metadata = {
  title: 'Undo the email change',
  robots: { index: false },
  // The token is in the address: never send it to another site in a Referer header.
  referrer: 'no-referrer',
};

export default function UndoEmailChangePage() {
  return (
    <AuthShell title="Undo the email change">
      <Suspense>
        <EmailChangeLink action="undo" />
      </Suspense>
    </AuthShell>
  );
}
