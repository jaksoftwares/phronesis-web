'use client';

import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  Alert,
  Badge,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import { relationshipLabel, type LinkedGuardian } from './links';

/** Account → parents and guardians, for learners: who is linked, consent, and (from 18) what they see. */
export function MyGuardians() {
  const api = useApi();
  const profile = api.query.useQuery('get', '/api/v1/me/learner-profile');
  const guardians = api.query.useQuery('get', '/api/v1/me/guardians');
  const [ending, setEnding] = useState<LinkedGuardian | null>(null);
  const isMinor = profile.data?.isMinor ?? true;

  function refresh() {
    void guardians.refetch();
    void profile.refetch();
  }

  return (
    <>
      <PageHeader
        title="Parents and guardians"
        description="People linked to your account. They can see your progress, attendance and payments, and can pay for your learning."
      />
      <div className="flex max-w-3xl flex-col gap-6">
        {profile.data?.needsGuardianConsent ? (
          <Alert tone="warning" title="A parent or guardian needs to be linked">
            Because you&apos;re under 18, a parent or guardian needs to link to your account and
            give consent before you can buy a plan or join live classes. Invite them below.
          </Alert>
        ) : null}
        <InviteGuardianCard onSent={refresh} />
        {guardians.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : guardians.isError ? (
          <ErrorState error={guardians.error} onRetry={() => void guardians.refetch()} />
        ) : guardians.data.length === 0 ? (
          <EmptyState title="Nobody linked yet">
            When a parent or guardian accepts your invitation, they appear here.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-4" aria-label="Linked parents and guardians">
            {guardians.data.map((g) => (
              <li key={g.linkId}>
                <GuardianCard
                  guardian={g}
                  isMinor={isMinor}
                  onChanged={refresh}
                  onEnd={() => setEnding(g)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={ending !== null}
        onOpenChange={(open) => !open && setEnding(null)}
        title={ending?.status === 'Active' ? `Remove ${ending.name}?` : 'Withdraw this invitation?'}
        description={
          ending?.status === 'Active'
            ? 'They will no longer see your progress, attendance or payments. They will be told by email.'
            : 'The link in the email will stop working.'
        }
        confirmLabel={ending?.status === 'Active' ? 'Remove' : 'Withdraw'}
        tone="destructive"
        onConfirm={async () => {
          if (!ending) return;
          try {
            await api.fetch.DELETE('/api/v1/me/guardians/{id}', {
              params: { path: { id: ending.linkId } },
            });
            toast.success(ending.status === 'Active' ? 'Removed' : 'Invitation withdrawn');
            refresh();
          } catch (e) {
            toast.error("That didn't work", userMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}

function GuardianCard({
  guardian: g,
  isMinor,
  onChanged,
  onEnd,
}: {
  guardian: LinkedGuardian;
  isMinor: boolean;
  onChanged: () => void;
  onEnd: () => void;
}) {
  const api = useApi();

  async function setVisibility(key: 'progress' | 'attendance' | 'payments', value: boolean) {
    try {
      await api.fetch.PUT('/api/v1/me/guardians/{id}/visibility', {
        params: { path: { id: g.linkId } },
        body: { ...g.visibility, [key]: value },
      });
      onChanged();
    } catch (e) {
      toast.error('Not changed', userMessage(e));
    }
  }

  if (g.status !== 'Active') {
    return (
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-body text-ink font-semibold break-all">{g.invitedEmail}</span>
            <span className="text-body-s text-ink-2">
              Invitation sent. It works until {g.expiresAt ? formatDate(g.expiresAt) : ''}.
            </span>
          </div>
          <Button
            variant="tertiary"
            size="sm"
            aria-label={`Withdraw the invitation to ${g.invitedEmail}`}
            onClick={onEnd}
          >
            Withdraw
          </Button>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader title={g.name ?? ''} description={g.email ?? undefined} />
      <CardBody className="flex flex-col gap-4">
        <ul className="flex flex-wrap gap-1.5" aria-label={`About ${g.name}`}>
          <li>
            <Badge>{relationshipLabel(g.relationship)}</Badge>
          </li>
          {g.isPrimaryPayer ? (
            <li>
              <Badge tone="gold">Main payer</Badge>
            </li>
          ) : null}
          <li>
            {g.consentGivenAt ? (
              <StatusPill tone="success">Consent given {formatDate(g.consentGivenAt)}</StatusPill>
            ) : null}
          </li>
        </ul>
        <fieldset className="flex flex-col gap-1">
          <legend className="text-body-s text-ink mb-1 font-semibold">What {g.name} can see</legend>
          <Switch
            label="Progress"
            checked={g.visibility.progress}
            disabled={isMinor}
            onCheckedChange={(v) => void setVisibility('progress', v)}
          />
          <Switch
            label="Attendance"
            checked={g.visibility.attendance}
            disabled={isMinor}
            onCheckedChange={(v) => void setVisibility('attendance', v)}
          />
          <Switch
            label="Payments"
            checked={g.visibility.payments}
            disabled={isMinor}
            onCheckedChange={(v) => void setVisibility('payments', v)}
          />
          {isMinor ? (
            <p className="text-body-s text-ink-3">
              While you&apos;re under 18, your parents and guardians can see all of these.
            </p>
          ) : null}
        </fieldset>
        {isMinor ? null : (
          <div>
            <Button variant="tertiary" size="sm" aria-label={`Remove ${g.name}`} onClick={onEnd}>
              Remove
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function InviteGuardianCard({ onSent }: { onSent: () => void }) {
  const api = useApi();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) {
      setError("Enter your parent's or guardian's email address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST('/api/v1/me/guardians/invitations', { body: { email: email.trim() } });
      toast.success(`Invitation sent to ${email.trim()}`);
      setEmail('');
      onSent();
    } catch (e) {
      setError(isApiError(e) ? (e.fieldErrors.email?.[0] ?? e.message) : userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Invite a parent or guardian"
        description="They'll get an email and need a Phronesis parent or guardian account to accept."
      />
      <CardBody>
        <form onSubmit={send} noValidate className="flex flex-wrap items-start gap-3">
          <Field label="Their email address" error={error} className="min-w-64 flex-1">
            <Input
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Button type="submit" variant="secondary" loading={busy} className="mt-7">
            Send invitation
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
