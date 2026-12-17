'use client';

import { CheckCircle2 } from 'lucide-react';
import NextLink from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { Spinner } from '@/components/ui/spinner';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';

type State =
  | { status: 'checking' }
  | { status: 'done'; email: string }
  | { status: 'failed'; message: string };

const COPY = {
  confirm: {
    path: '/api/v1/auth/email/confirm',
    checking: 'Confirming your new email address…',
    failedTitle: "We couldn't change your email address",
    expired:
      'This link has expired or has already been used. Your account still uses its previous address; you can ask for a new link from your account page.',
  },
  undo: {
    path: '/api/v1/auth/email/undo',
    checking: 'Undoing the change…',
    failedTitle: "We couldn't undo the change",
    expired:
      'This link has expired or has already been used. If someone else has your account, reset your password from the sign-in page or contact Phronesis support.',
  },
} as const;

/**
 * Opened from an emailed link: confirms a new address, or (from the previous address) reverses a
 * change. The token is sent with a POST from the page, so mail scanners that pre-fetch links can't use it up.
 */
export function EmailChangeLink({ action }: { action: 'confirm' | 'undo' }) {
  const api = useApi();
  const copy = COPY[action];
  const token = useSearchParams().get('token');
  const [state, setState] = useState<State>(
    token ? { status: 'checking' } : { status: 'failed', message: 'This link is incomplete.' }
  );
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    api.fetch
      .POST(copy.path, { body: { token } })
      .then(({ data }) => setState({ status: 'done', email: data?.email ?? '' }))
      .catch((error: unknown) =>
        setState({
          status: 'failed',
          message:
            isApiError(error) && error.code === 'identity.verification_link_invalid'
              ? copy.expired
              : userMessage(error),
        })
      );
  }, [api, token, copy]);

  if (state.status === 'checking') {
    return (
      <div className="flex items-center gap-3 py-4" role="status" aria-live="polite">
        <Spinner />
        <span className="text-body text-ink-2">{copy.checking}</span>
      </div>
    );
  }

  if (state.status === 'failed') {
    return (
      <div className="flex flex-col gap-5">
        <Alert tone="warning" title={copy.failedTitle}>
          {state.message}
        </Alert>
        <Button asChild variant="secondary" fullWidth>
          <NextLink href={action === 'confirm' ? '/account' : '/forgot-password'}>
            {action === 'confirm' ? 'Go to your account' : 'Reset your password'}
          </NextLink>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" role="status" aria-live="polite">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="text-success mt-0.5 size-6 shrink-0" aria-hidden="true" />
        {action === 'confirm' ? (
          <p className="text-body text-ink">
            Your account now uses <strong className="break-all">{state.email}</strong>. Use it next
            time you sign in.
          </p>
        ) : (
          <p className="text-body text-ink">
            Your account is back on <strong className="break-all">{state.email}</strong> and
            everyone has been signed out. We&apos;ve emailed you a link to set a new password.
            Please do that now, because whoever made the change knew your password.
          </p>
        )}
      </div>
      <Button asChild fullWidth>
        {action === 'confirm' ? (
          <NextLink href="/account">Go to your account</NextLink>
        ) : (
          <NextLink href="/login">Go to sign in</NextLink>
        )}
      </Button>
    </div>
  );
}
