import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { AcceptLink } from '@/features/people/accept-link';

export const metadata: Metadata = {
  title: 'Link a learner and a parent or guardian',
  robots: { index: false },
  // The token is in the address: never send it to another site in a Referer header.
  referrer: 'no-referrer',
};

export default function AcceptLinkPage() {
  return (
    <AuthShell title="Link a learner and a parent or guardian">
      <Suspense>
        <AcceptLink />
      </Suspense>
    </AuthShell>
  );
}
