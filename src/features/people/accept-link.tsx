'use client';

import NextLink from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { useRestoredSession } from '@/lib/session/session-provider';
import { CONSENT_STATEMENT, RELATIONSHIPS, type Relationship } from './links';

function Busy({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-4" role="status" aria-live="polite">
      <Spinner />
      <span className="text-body text-ink-2">{label}</span>
    </div>
  );
}

/** Opened from a link invitation email. Signing in comes first; then the invited person accepts. */
export function AcceptLink() {
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const state = useRestoredSession();

  useEffect(() => {
    if (state.status === 'anonymous') {
      router.replace(`/login?next=${encodeURIComponent(`/accept-link?token=${token}`)}`);
    }
  }, [state.status, router, token]);

  if (!token) {
    return (
      <Alert tone="warning" title="This link is incomplete">
        Open the invitation from the email again.
      </Alert>
    );
  }
  if (state.status !== 'authenticated') return <Busy label="Checking you're signed in…" />;
  return <Invitation token={token} />;
}

function Invitation({ token }: { token: string }) {
  const api = useApi();
  const preview = api.query.useQuery(
    'post',
    '/api/v1/links/preview',
    { body: { token } },
    { retry: false }
  );
  const [relationship, setRelationship] = useState<Relationship | ''>('');
  const [primary, setPrimary] = useState(false);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (preview.isPending) return <Busy label="Opening the invitation…" />;
  if (preview.isError) {
    return (
      <Alert tone="warning" title="This invitation can't be used">
        {userMessage(preview.error)}
      </Alert>
    );
  }

  const p = preview.data;
  const asGuardian = p.initiator === 'Learner';
  const home = asGuardian ? '/family' : '/account/guardians';

  if (done) {
    return (
      <div className="flex flex-col gap-5" role="status" aria-live="polite">
        <Alert tone="success" title="You're linked">
          You and {p.invitedBy} are now linked. You&apos;ll both get an email about it.
        </Alert>
        <Button asChild fullWidth>
          <NextLink href={home}>
            {asGuardian ? 'Go to your learners' : 'See your parents and guardians'}
          </NextLink>
        </Button>
      </div>
    );
  }

  if (!p.forThisAccount) {
    return (
      <Alert tone="warning" title="This invitation was sent to a different email address">
        Sign out, then sign in (or create an account) with the address the invitation was sent to.
      </Alert>
    );
  }

  async function accept() {
    const found: Record<string, string> = {};
    if (asGuardian && !relationship) found.relationship = "Say how you're related to them.";
    if (asGuardian && !consent) found.consent = 'Tick the box to give your consent.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      await api.fetch.POST('/api/v1/links/accept', {
        body: { token, relationship: relationship || null, isPrimaryPayer: primary, consent },
      });
      setDone(true);
    } catch (e) {
      if (isApiError(e) && Object.keys(e.fieldErrors).length > 0) {
        setErrors(Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, v[0]])));
      } else {
        setErrors({ form: userMessage(e) });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-body text-ink">
        {asGuardian
          ? `${p.invitedBy} has asked you to be their parent or guardian. Once linked, you can see their progress, attendance and payments, and pay for their learning.`
          : `${p.invitedBy} has asked to be linked to your account as your parent or guardian. Once linked, they can see your progress, attendance and payments, and pay for your learning.`}
      </p>
      {errors.form ? (
        <Alert tone="danger" title="You weren't linked">
          {errors.form}
        </Alert>
      ) : null}
      {asGuardian ? (
        <>
          <Field label="You are their" error={errors.relationship} required className="max-w-xs">
            <Select
              options={RELATIONSHIPS}
              value={relationship}
              onValueChange={(v) => setRelationship(v as Relationship)}
              placeholder="Choose…"
            />
          </Field>
          <Checkbox
            label="I'm the one who usually pays for their learning"
            checked={primary}
            onCheckedChange={(c) => setPrimary(c === true)}
          />
          <div className="flex flex-col gap-1">
            <Checkbox
              label={CONSENT_STATEMENT}
              checked={consent}
              onCheckedChange={(c) => setConsent(c === true)}
            />
            {errors.consent ? (
              <p className="text-body-s text-danger" role="alert">
                {errors.consent}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
      <Button fullWidth loading={busy} onClick={() => void accept()}>
        Accept and link
      </Button>
    </div>
  );
}
