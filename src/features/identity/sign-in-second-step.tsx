'use client';

import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/display';
import { Spinner } from '@/components/ui/spinner';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useSessionManager } from '@/lib/api/provider';
import type { MfaChallenge, MfaSetup } from '@/lib/session/session-manager';
import { useSessionActions } from '@/lib/session/session-provider';
import { CodeForm, MfaSetUpPanel, RecoveryCodesPanel } from './mfa-parts';

/** A refusal that means "start again from the password" rather than "try another code". */
function endsSignIn(error: unknown): boolean {
  return (
    isApiError(error) &&
    (error.code === 'auth.mfa_challenge_ended' || error.code === 'auth.account_locked')
  );
}

function StartAgain({ message, onRestart }: { message: string; onRestart: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="danger" title="Please sign in again">
        {message}
      </Alert>
      <button
        type="button"
        className="text-crimson self-start font-semibold hover:underline"
        onClick={onRestart}
      >
        Back to sign in
      </button>
    </div>
  );
}

/** Enter the code from the authenticator app (or a recovery code). */
export function VerifyStep({
  challenge,
  onRestart,
}: {
  challenge: MfaChallenge;
  onRestart: () => void;
}) {
  const { completeMfa } = useSessionActions();
  const [ended, setEnded] = useState<string | null>(null);

  if (ended) return <StartAgain message={ended} onRestart={onRestart} />;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-ink-2">
        Open your authenticator app and enter the code for Phronesis Homeschool.
      </p>
      <CodeForm
        label="6-digit code"
        submitLabel="Verify"
        allowRecovery
        onSubmit={async (code) => {
          try {
            await completeMfa(challenge, code);
          } catch (error) {
            if (endsSignIn(error)) {
              setEnded(userMessage(error));
              return;
            }
            throw error;
          }
        }}
      />
    </div>
  );
}

/** Staff without two-step verification set it up before their first session. */
export function EnrolStep({
  challenge,
  onRestart,
}: {
  challenge: MfaChallenge;
  onRestart: () => void;
}) {
  const manager = useSessionManager();
  const { reload } = useSessionActions();
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [ended, setEnded] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    manager
      .startMfaSetUp(challenge)
      .then((s) => live && setSetup(s))
      .catch((error: unknown) => live && setEnded(userMessage(error)));
    return () => {
      live = false;
    };
  }, [manager, challenge]);

  if (ended) return <StartAgain message={ended} onRestart={onRestart} />;

  if (codes) {
    // Signed in already (the cookie and token are set); loading the session takes the person on.
    return <RecoveryCodesPanel codes={codes} doneLabel="Continue" onDone={() => void reload()} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info" title="Set up two-step verification">
        Staff accounts are protected by a code from an authenticator app as well as your password.
        It takes about a minute.
      </Alert>
      {setup ? (
        <MfaSetUpPanel
          setup={setup}
          onConfirm={async (code) => {
            try {
              setCodes(await manager.confirmMfaSetUp(challenge, code));
            } catch (error) {
              if (endsSignIn(error)) {
                setEnded(userMessage(error));
                return;
              }
              throw error;
            }
          }}
        />
      ) : (
        <div className="flex justify-center py-6" role="status" aria-live="polite">
          <Spinner />
          <span className="sr-only">Preparing set-up</span>
        </div>
      )}
    </div>
  );
}
