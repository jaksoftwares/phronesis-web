'use client';

import NextLink from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { landingFor } from '@/lib/landing';
import type { Session } from '@/lib/session/permissions';

/** The way back to a signed-in person's own area. Loaded only for them. */
export function MyAreaLink({ session, stacked }: { session: Session; stacked: boolean }) {
  return (
    <NextLink
      href={landingFor(session)}
      className={buttonVariants({
        variant: 'secondary',
        size: stacked ? 'md' : 'sm',
        fullWidth: stacked,
      })}
    >
      Go to my area
    </NextLink>
  );
}
