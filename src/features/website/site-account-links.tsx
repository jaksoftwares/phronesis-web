'use client';

import { clsx } from 'clsx';
import dynamic from 'next/dynamic';
import NextLink from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { useRestoredSession } from '@/lib/session/session-provider';

const MyAreaLink = dynamic(() => import('./my-area-link').then((m) => m.MyAreaLink));

/** Sign in and create an account, or, for someone signed in, the way to their own area. */
export function SiteAccountLinks({
  signUpOpen,
  stacked = false,
}: {
  signUpOpen: boolean;
  /** One under the other at full width, for the phone menu. */
  stacked?: boolean;
}) {
  const state = useRestoredSession();
  // Nothing until it is known, so a signed-in person never sees "Sign in" flash past.
  if (state.status === 'loading') return null;
  const size = stacked ? 'md' : 'sm';
  return (
    <div className={clsx('flex gap-2', stacked ? 'flex-col' : 'items-center')}>
      {state.status === 'authenticated' ? (
        <MyAreaLink session={state.session} stacked={stacked} />
      ) : (
        <>
          <NextLink
            href="/login"
            className={buttonVariants({ variant: 'neutral', size, fullWidth: stacked })}
          >
            Sign in
          </NextLink>
          {signUpOpen ? (
            <NextLink
              href="/register"
              className={buttonVariants({ variant: 'primary', size, fullWidth: stacked })}
            >
              Create an account
            </NextLink>
          ) : null}
        </>
      )}
    </div>
  );
}
