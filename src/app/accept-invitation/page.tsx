import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { AcceptInvitation } from '@/features/staff/accept-invitation';

export const metadata: Metadata = {
  title: 'Join the Phronesis team',
  robots: { index: false },
  // The token is in the address: never send it to another site in a Referer header.
  referrer: 'no-referrer',
};

export default function AcceptInvitationPage() {
  return (
    <AuthShell title="Join the Phronesis team">
      <Suspense>
        <AcceptInvitation />
      </Suspense>
    </AuthShell>
  );
}
