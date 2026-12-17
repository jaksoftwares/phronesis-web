'use client';

import { ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi, useSessionManager } from '@/lib/api/provider';
import type { MfaSetup } from '@/lib/session/session-manager';
import { useSession, useSessionActions } from '@/lib/session/session-provider';
import { CodeForm, MfaSetUpPanel, RecoveryCodesPanel } from './mfa-parts';

type Mode =
  | { kind: 'view' }
  | { kind: 'password' }
  | { kind: 'setUp'; setup: MfaSetup }
  | { kind: 'codes'; codes: string[] }
  | { kind: 'regenerate' }
  | { kind: 'disable' };

/** Account settings: turn two-step verification on, make new recovery codes, or (members only) turn it off. */
export function TwoStepCard() {
  const api = useApi();
  const manager = useSessionManager();
  const { reload } = useSessionActions();
  const { session } = useSession();
  const status = api.query.useQuery('get', '/api/v1/me/mfa');
  const [mode, setMode] = useState<Mode>({ kind: 'view' });

  async function startSetUp(currentPassword: string) {
    const { data } = await api.fetch.POST('/api/v1/me/mfa/setup', { body: { currentPassword } });
    if (data) setMode({ kind: 'setUp', setup: data });
  }

  async function finished() {
    setMode({ kind: 'view' });
    await status.refetch();
    // A new token picks up staff access if this sign-in has now passed two-step verification.
    await manager.refresh();
    await reload();
  }

  const body = (() => {
    if (status.isPending) return <Skeleton className="h-16 w-full" />;
    if (status.isError)
      return <ErrorState error={status.error} onRetry={() => void status.refetch()} />;
    const s = status.data;

    switch (mode.kind) {
      case 'password':
        return <PasswordForm onSubmit={startSetUp} onCancel={() => setMode({ kind: 'view' })} />;
      case 'setUp':
        return (
          <MfaSetUpPanel
            setup={mode.setup}
            onConfirm={async (code) => {
              const { data } = await api.fetch.POST('/api/v1/me/mfa/setup/confirm', {
                body: { code },
              });
              if (data) setMode({ kind: 'codes', codes: data.recoveryCodes });
            }}
          />
        );
      case 'codes':
        return (
          <RecoveryCodesPanel codes={mode.codes} doneLabel="Done" onDone={() => void finished()} />
        );
      case 'regenerate':
        return (
          <div className="flex flex-col gap-3">
            <p className="text-body text-ink-2">
              Your old recovery codes will stop working. Enter a code from your app to continue.
            </p>
            <CodeForm
              label="6-digit code"
              submitLabel="Make new recovery codes"
              onSubmit={async (code) => {
                const { data } = await api.fetch.POST('/api/v1/me/mfa/recovery-codes', {
                  body: { code },
                });
                if (data) setMode({ kind: 'codes', codes: data.recoveryCodes });
              }}
            />
            <Button variant="tertiary" onClick={() => setMode({ kind: 'view' })}>
              Cancel
            </Button>
          </div>
        );
      case 'disable':
        return (
          <div className="flex flex-col gap-3">
            <p className="text-body text-ink-2">
              Signing in will need only your password. Enter a code from your app to confirm.
            </p>
            <CodeForm
              label="6-digit code"
              submitLabel="Turn off two-step verification"
              allowRecovery
              onSubmit={async (code) => {
                await api.fetch.POST('/api/v1/me/mfa/disable', { body: { code } });
                await finished();
              }}
            />
            <Button variant="tertiary" onClick={() => setMode({ kind: 'view' })}>
              Cancel
            </Button>
          </div>
        );
      default:
        return s.enabled ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <StatusPill tone="success">On</StatusPill>
              <span className="text-body-s text-ink-2">
                {s.recoveryCodesLeft === 1
                  ? '1 recovery code left'
                  : `${s.recoveryCodesLeft} recovery codes left`}
              </span>
            </div>
            {Number(s.recoveryCodesLeft) <= 3 ? (
              <Alert tone="warning" title="You're running low on recovery codes">
                Make new ones so you can still sign in if you lose your phone.
              </Alert>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => setMode({ kind: 'regenerate' })}>
                Make new recovery codes
              </Button>
              {s.required ? null : (
                <Button variant="tertiary" onClick={() => setMode({ kind: 'disable' })}>
                  Turn off
                </Button>
              )}
            </div>
            {s.required ? (
              <p className="text-body-s text-ink-3">
                Staff accounts must keep two-step verification on.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="text-ink-3 mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <p className="text-body text-ink-2">
                Protect your account with a code from an authenticator app on your phone, as well as
                your password.
              </p>
            </div>
            <div>
              <Button onClick={() => setMode({ kind: 'password' })}>
                Set up two-step verification
              </Button>
            </div>
          </div>
        );
    }
  })();

  return (
    <Card className="max-w-2xl">
      <CardHeader title="Two-step verification" description="A second check when you sign in." />
      <CardBody className="flex flex-col gap-4">
        {session?.mfa.staffAccessNeedsSetUp ? (
          <Alert tone="warning" title="Set this up to use the Staff Console">
            Your account has a staff role. Staff access stays switched off until two-step
            verification is on.
          </Alert>
        ) : null}
        {body}
      </CardBody>
    </Card>
  );
}

/** Asks for the password before set-up starts, so a device left signed in can't be used to add someone else's app. */
function PasswordForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (password: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password) {
      setError('Enter your current password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(password);
    } catch (e) {
      setError((isApiError(e) ? e.fieldErrors.currentPassword?.[0] : null) ?? userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-4">
      <Field label="Current password" hint="To check it's really you." error={error} required>
        <Input
          type="password"
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          Continue
        </Button>
        <Button variant="tertiary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
