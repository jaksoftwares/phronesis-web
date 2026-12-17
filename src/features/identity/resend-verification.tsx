'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';

/** The API sends at most one link a minute; the button waits the same time so it never looks broken. */
const COOL_DOWN_SECONDS = 60;

/**
 * Asks for a new confirmation link. The answer is the same whether or not the address has an account,
 * so the message never says "sent" as fact.
 */
export function ResendVerification({
  email,
  variant = 'secondary',
}: {
  email: string;
  variant?: 'secondary' | 'tertiary';
}) {
  const api = useApi();
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setStatus('sending');
    setError(null);
    try {
      await api.fetch.POST('/api/v1/auth/verify-email/resend', { body: { email } });
      setStatus('sent');
      setWait(COOL_DOWN_SECONDS);
    } catch (e) {
      setStatus('error');
      setError(userMessage(e));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant={variant} onClick={resend} loading={status === 'sending'} disabled={wait > 0}>
        {wait > 0 ? `Send another link in ${wait}s` : 'Send a new link'}
      </Button>
      <p className="text-body-s text-ink-2" role="status" aria-live="polite">
        {status === 'sent'
          ? `If ${email} is waiting for confirmation, a new link is on its way.`
          : null}
        {status === 'error' ? error : null}
      </p>
    </div>
  );
}
