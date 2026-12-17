'use client';

import { UserPlus } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { ConfirmDialog, Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Badge, Card, CardBody, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import {
  CONSENT_STATEMENT,
  RELATIONSHIPS,
  relationshipLabel,
  type LinkedLearner,
  type Relationship,
} from './links';

/** Family portal home: the learners linked to this guardian, and invitations still open. */
export function FamilyHome() {
  const api = useApi();
  const learners = api.query.useQuery('get', '/api/v1/me/linked-learners');
  const [editing, setEditing] = useState<LinkedLearner | null>(null);
  const [ending, setEnding] = useState<LinkedLearner | null>(null);
  const learning = useEnabledFeatures().has('learning');

  const body = (() => {
    if (learners.isPending) return <Skeleton className="h-40 w-full max-w-3xl" />;
    if (learners.isError)
      return <ErrorState error={learners.error} onRetry={() => void learners.refetch()} />;
    if (learners.data.length === 0)
      return (
        <EmptyState
          title="No learners linked yet"
          action={<InviteLearnerButton onSent={() => void learners.refetch()} />}
        >
          Invite your child with the email address they use for Phronesis. Once they accept,
          you&apos;ll see them here.
        </EmptyState>
      );
    return (
      <ul className="grid max-w-4xl gap-4 md:grid-cols-2" aria-label="Linked learners">
        {learners.data.map((l) => (
          <li key={l.linkId}>
            <Card className="h-full">
              <CardBody className="flex h-full flex-col gap-3">
                {l.status === 'Active' ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className="text-body text-ink font-semibold">{l.name}</span>
                        <span className="text-body-s text-ink-3">
                          Grade {l.grade} · <span className="font-mono">{l.admissionNumber}</span>
                        </span>
                      </div>
                      <StatusPill tone="success">Linked</StatusPill>
                    </div>
                    <ul
                      className="flex flex-wrap gap-1.5"
                      aria-label={`About your link with ${l.name}`}
                    >
                      <li>
                        <Badge>{relationshipLabel(l.relationship)}</Badge>
                      </li>
                      {l.isPrimaryPayer ? (
                        <li>
                          <Badge tone="gold">Main payer</Badge>
                        </li>
                      ) : null}
                      {l.isMinor ? (
                        <li>
                          <Badge>Under 18</Badge>
                        </li>
                      ) : null}
                    </ul>
                    {learning && l.learnerId ? (
                      l.visibility.progress ? (
                        <NextLink
                          href={`/family/learners/${l.learnerId}`}
                          className="text-body-s text-crimson font-semibold hover:underline"
                        >
                          See {l.name}&apos;s progress
                        </NextLink>
                      ) : (
                        <p className="text-body-s text-ink-3">
                          {l.name} keeps their progress private.
                        </p>
                      )
                    ) : null}
                    <div className="mt-auto flex flex-wrap gap-2">
                      <Button
                        variant="tertiary"
                        size="sm"
                        aria-label={`Edit your link with ${l.name}`}
                        onClick={() => setEditing(l)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="tertiary"
                        size="sm"
                        aria-label={`Remove your link with ${l.name}`}
                        onClick={() => setEnding(l)}
                      >
                        Remove
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="text-body text-ink font-semibold break-all">
                        {l.invitedEmail}
                      </span>
                      <StatusPill tone="info">Waiting for them</StatusPill>
                    </div>
                    <p className="text-body-s text-ink-2">
                      Invitation sent. It works until {l.expiresAt ? formatDate(l.expiresAt) : ''}.
                    </p>
                    <div className="mt-auto">
                      <Button
                        variant="tertiary"
                        size="sm"
                        aria-label={`Withdraw the invitation to ${l.invitedEmail}`}
                        onClick={() => setEnding(l)}
                      >
                        Withdraw
                      </Button>
                    </div>
                  </>
                )}
              </CardBody>
            </Card>
          </li>
        ))}
      </ul>
    );
  })();

  return (
    <>
      <PageHeader
        title="Your learners"
        description="Children linked to your account. You can see their progress, attendance and payments, and pay for their learning."
        actions={
          learners.data && learners.data.length > 0 ? (
            <InviteLearnerButton onSent={() => void learners.refetch()} />
          ) : null
        }
      />
      {body}
      {editing ? (
        <EditLinkDialog
          link={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void learners.refetch();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={ending !== null}
        onOpenChange={(open) => !open && setEnding(null)}
        title={
          ending?.status === 'Active'
            ? `Remove your link with ${ending.name}?`
            : 'Withdraw this invitation?'
        }
        description={
          ending?.status === 'Active'
            ? 'You will no longer see their progress, attendance or payments. They will be told by email.'
            : 'The link in the email will stop working.'
        }
        confirmLabel={ending?.status === 'Active' ? 'Remove link' : 'Withdraw'}
        tone="destructive"
        onConfirm={async () => {
          if (!ending) return;
          try {
            await api.fetch.DELETE('/api/v1/me/linked-learners/{id}', {
              params: { path: { id: ending.linkId } },
            });
            toast.success(ending.status === 'Active' ? 'Link removed' : 'Invitation withdrawn');
            void learners.refetch();
          } catch (e) {
            toast.error("That didn't work", userMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}

function InviteLearnerButton({ onSent }: { onSent: () => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [relationship, setRelationship] = useState<Relationship | ''>('');
  const [primary, setPrimary] = useState(false);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);

  function reset() {
    setEmail('');
    setRelationship('');
    setPrimary(false);
    setConsent(false);
    setErrors({});
  }

  async function send() {
    const found: Record<string, string> = {};
    if (!email.trim()) found.email = "Enter your child's email address.";
    if (!relationship) found.relationship = "Say how you're related to them.";
    if (!consent) found.consent = 'Tick the box to give your consent.';
    setErrors(found);
    if (Object.keys(found).length > 0 || !relationship) return;

    setBusy(true);
    try {
      await api.fetch.POST('/api/v1/me/linked-learners/invitations', {
        body: { email: email.trim(), relationship, isPrimaryPayer: primary, consent },
      });
      toast.success(`Invitation sent to ${email.trim()}`);
      setOpen(false);
      reset();
      onSent();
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
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button leadingIcon={<UserPlus aria-hidden="true" />} onClick={() => setOpen(true)}>
        Link a learner
      </Button>
      <DialogContent
        title="Link a learner"
        description="We email them an invitation. Once they accept, they're linked to you."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void send()}>
              Send invitation
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {errors.form ? (
            <Alert tone="danger" title="The invitation wasn't sent">
              {errors.form}
            </Alert>
          ) : null}
          <Field
            label="Your child's email address"
            hint="The one they use, or will use, to sign in to Phronesis."
            error={errors.email}
            required
          >
            <Input
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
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
              aria-invalid={errors.consent ? true : undefined}
              onCheckedChange={(c) => setConsent(c === true)}
            />
            {errors.consent ? (
              <p className="text-body-s text-danger" role="alert">
                {errors.consent}
              </p>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditLinkDialog({
  link,
  onClose,
  onSaved,
}: {
  link: LinkedLearner;
  onClose: () => void;
  onSaved: () => void;
}) {
  const api = useApi();
  const [relationship, setRelationship] = useState<Relationship>(link.relationship ?? 'Guardian');
  const [primary, setPrimary] = useState(link.isPrimaryPayer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.fetch.PATCH('/api/v1/me/linked-learners/{id}', {
        params: { path: { id: link.linkId } },
        body: { relationship, isPrimaryPayer: primary },
      });
      toast.success('Saved');
      onSaved();
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        size="sm"
        title={`Your link with ${link.name}`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void save()}>
              Save
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {error ? (
            <Alert tone="danger" title="Not saved">
              {error}
            </Alert>
          ) : null}
          <Field label="You are their">
            <Select
              options={RELATIONSHIPS}
              value={relationship}
              onValueChange={(v) => setRelationship(v as Relationship)}
            />
          </Field>
          <Checkbox
            label="I'm the one who usually pays for their learning"
            description="Only one parent or guardian can be the main payer. Choosing this changes it from anyone else."
            checked={primary}
            onCheckedChange={(c) => setPrimary(c === true)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
