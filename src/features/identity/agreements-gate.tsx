'use client';

import { useState } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Alert } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { PendingAgreement } from '@/lib/session/permissions';
import { useSessionActions } from '@/lib/session/session-provider';

const HREF: Record<PendingAgreement['kind'], string> = {
  Terms: '/legal/terms',
  Privacy: '/legal/privacy',
};

/**
 * Shown instead of a signed-in surface while the person has not accepted the current terms or privacy
 * notice (a new version was published since they last agreed). Signing out is always possible.
 */
export function AgreementsGate({ pending }: { pending: readonly PendingAgreement[] }) {
  const api = useApi();
  const { reload, signOut } = useSessionActions();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST('/api/v1/me/agreements', {
        body: { agreements: pending.map((a) => ({ kind: a.kind, version: a.version })) },
      });
      await reload();
    } catch (e) {
      // Usually a newer version was published a moment ago: reloading shows it.
      setError(userMessage(e));
      await reload().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="We've updated our terms"
      description="Please read what changed and accept it to continue using Phronesis."
    >
      {error ? (
        <Alert tone="danger" title="Your acceptance wasn't saved">
          {error}
        </Alert>
      ) : null}
      <ul className="flex flex-col gap-4">
        {pending.map((agreement) => (
          <li key={agreement.kind} className="border-line rounded-md border p-4">
            <p className="text-body text-ink font-semibold">
              <TextLink href={HREF[agreement.kind]} external>
                {agreement.title}
              </TextLink>{' '}
              <span className="text-body-s text-ink-3 font-normal">
                (version {agreement.version})
              </span>
            </p>
            {agreement.changeSummary ? (
              <p className="text-body-s text-ink-2 mt-2">
                <span className="text-ink font-semibold">What changed: </span>
                {agreement.changeSummary}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <Checkbox
        checked={agreed}
        onCheckedChange={(checked) => setAgreed(checked === true)}
        label="I have read and accept the updated documents."
      />
      <div className="flex flex-col gap-3">
        <Button fullWidth onClick={accept} disabled={!agreed} loading={busy}>
          Accept and continue
        </Button>
        <Button fullWidth variant="tertiary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </AuthShell>
  );
}
