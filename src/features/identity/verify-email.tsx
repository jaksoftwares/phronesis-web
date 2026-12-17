'use client';

import { CheckCircle2 } from 'lucide-react';
import NextLink from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { ResendVerification } from './resend-verification';

type State =
  { status: 'checking' } | { status: 'confirmed' } | { status: 'failed'; message: string };

/**
 * Opened from the emailed link. The token is sent with a POST from the page (not by following the
 * link), so mail scanners that pre-fetch links cannot use it up.
 */
export function VerifyEmail() {
  const api = useApi();
  const token = useSearchParams().get('token');
  const [state, setState] = useState<State>(
    token
      ? { status: 'checking' }
      : { status: 'failed', message: 'This link is incomplete. Ask for a new one below.' }
  );
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    api.fetch
      .POST('/api/v1/auth/verify-email', { body: { token } })
      .then(() => setState({ status: 'confirmed' }))
      .catch((error: unknown) => setState({ status: 'failed', message: userMessage(error) }));
  }, [api, token]);

  if (state.status === 'checking') {
    return (
      <div className="flex items-center gap-3 py-4" role="status" aria-live="polite">
        <Spinner />
        <span className="text-body text-ink-2">Confirming your email address…</span>
      </div>
    );
  }

  if (state.status === 'confirmed') {
    return (
      <div className="flex flex-col gap-5" role="status" aria-live="polite">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="text-success mt-0.5 size-6 shrink-0" aria-hidden="true" />
          <p className="text-body text-ink">
            Your email address is confirmed. You can now sign in.
          </p>
        </div>
        <Button asChild fullWidth>
          <NextLink href="/login">Sign in</NextLink>
        </Button>
      </div>
    );
  }

  return <RequestNewLink message={state.message} />;
}

function RequestNewLink({ message }: { message: string }) {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-5">
      <Alert tone="warning" title="We couldn't confirm your email address">
        {message}
      </Alert>
      {submitted ? (
        <ResendVerification email={submitted} />
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (email.trim()) setSubmitted(email.trim());
          }}
        >
          <Field label="Email address" required>
            <Input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Button type="submit" variant="secondary">
            Continue
          </Button>
        </form>
      )}
    </div>
  );
}
