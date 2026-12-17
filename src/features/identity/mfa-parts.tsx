'use client';

import { Check, Copy } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { isApiError, userMessage } from '@/lib/api/errors';
import type { MfaSetup } from '@/lib/session/session-manager';

/** The first field error the API gave for `code`, or its general message. */
export function codeError(error: unknown): string {
  if (isApiError(error)) return error.fieldErrors.code?.[0] ?? error.message;
  return userMessage(error);
}

/** A code from the authenticator app (6 digits) or, where allowed, a recovery code. */
export function CodeForm({
  label,
  hint,
  submitLabel,
  allowRecovery = false,
  onSubmit,
}: {
  label: string;
  hint?: string;
  submitLabel: string;
  allowRecovery?: boolean;
  onSubmit: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) {
      setError(recovery ? 'Enter one of your recovery codes.' : 'Enter the 6-digit code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(code.trim());
    } catch (e) {
      setError(codeError(e));
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field
        label={recovery ? 'Recovery code' : label}
        hint={
          recovery
            ? 'One of the codes you saved when you set up two-step verification, e.g. k7mq-x2pd.'
            : hint
        }
        error={error}
        required
      >
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="one-time-code"
          inputMode={recovery ? 'text' : 'numeric'}
          autoCapitalize="off"
          spellCheck={false}
          maxLength={recovery ? 20 : 7}
          autoFocus
        />
      </Field>
      <Button type="submit" fullWidth loading={busy}>
        {submitLabel}
      </Button>
      {allowRecovery ? (
        <button
          type="button"
          className="text-body-s text-crimson self-center font-semibold hover:underline"
          onClick={() => {
            setRecovery((r) => !r);
            setCode('');
            setError(null);
          }}
        >
          {recovery ? 'Use a code from my authenticator app' : "I can't use my authenticator app"}
        </button>
      ) : null}
    </form>
  );
}

/** QR code for the authenticator app, drawn as SVG (no canvas, no network). */
function QrImage({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then(
      (svg) => {
        if (live) setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      }
    );
    return () => {
      live = false;
    };
  }, [value]);

  return (
    <div className="border-line bg-paper flex size-48 items-center justify-center rounded-md border p-2">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a generated data URL, not a site image
        <img
          src={src}
          alt="QR code for adding Phronesis to your authenticator app"
          className="size-full"
        />
      ) : null}
    </div>
  );
}

/** Step 1 of set-up: add the account to an authenticator app, then enter the code it shows. */
export function MfaSetUpPanel({
  setup,
  onConfirm,
}: {
  setup: MfaSetup;
  onConfirm: (code: string) => Promise<void>;
}) {
  const grouped = setup.secret.match(/.{1,4}/g)?.join(' ') ?? setup.secret;
  return (
    <div className="flex flex-col gap-5">
      <ol className="text-body text-ink-2 flex list-decimal flex-col gap-2 pl-5">
        <li>
          Open an authenticator app on your phone, such as Google Authenticator, Microsoft
          Authenticator or 1Password.
        </li>
        <li>Scan this QR code, or type in the key below it.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      <div className="flex flex-col items-center gap-3">
        <QrImage value={setup.otpAuthUri} />
        <p className="text-body-s text-ink-3 text-center">
          Key for typing in:
          <span className="text-ink mt-1 block font-mono tracking-wide break-words">{grouped}</span>
        </p>
      </div>
      <CodeForm
        label="Code from the app"
        submitLabel="Turn on two-step verification"
        onSubmit={onConfirm}
      />
    </div>
  );
}

/** Recovery codes, shown once. The person confirms they have kept them before going on. */
export function RecoveryCodesPanel({
  codes,
  onDone,
  doneLabel,
}: {
  codes: readonly string[];
  onDone: () => void;
  doneLabel: string;
}) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Alert tone="warning" title="Save your recovery codes">
        If you lose your phone, each of these codes lets you sign in once. Keep them somewhere safe,
        such as a password manager or on paper. You won&apos;t see them again.
      </Alert>
      <ul
        className="border-line bg-parchment grid grid-cols-2 gap-2 rounded-md border p-4 font-mono"
        aria-label="Recovery codes"
      >
        {codes.map((code) => (
          <li key={code} className="text-body text-ink">
            {code}
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        onClick={copy}
        leadingIcon={copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      >
        {copied ? 'Copied' : 'Copy codes'}
      </Button>
      <Checkbox
        checked={saved}
        onCheckedChange={(c) => setSaved(c === true)}
        label="I have saved my recovery codes."
      />
      <Button fullWidth disabled={!saved} onClick={onDone}>
        {doneLabel}
      </Button>
    </div>
  );
}
