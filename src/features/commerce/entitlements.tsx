'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import {
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { fromLocalInput } from '@/features/assessments/assessments';
import { useReferenceData } from '@/features/people/reference';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { GRANTS } from './plan-labels';

type EntitlementView = components['schemas']['EntitlementView'];
type EntitlementState = components['schemas']['EntitlementState'];

const LIST = '/api/v1/admin/users/{userId}/entitlements';

const STATE: Record<EntitlementState, { label: string; tone: Tone }> = {
  Active: { label: 'Active', tone: 'success' },
  Scheduled: { label: 'Starts later', tone: 'info' },
  UsedUp: { label: 'Used up', tone: 'neutral' },
  Ended: { label: 'Ended', tone: 'neutral' },
  Revoked: { label: 'Revoked', tone: 'warning' },
  Suspended: { label: 'Suspended', tone: 'warning' },
};

function what(e: EntitlementView): string {
  const label = GRANTS.find((k) => k.key === e.key)?.label ?? e.key;
  return e.grades && e.grades.length > 0
    ? `${label} (Grades ${e.grades.map(Number).join(', ')})`
    : label;
}

function origin(e: EntitlementView): string {
  if (e.source === 'Subscription') return 'From a subscription';
  if (e.source === 'Purchase') return 'From a purchase';
  return `Granted by staff: ${e.reason ?? ''}`;
}

/** Staff Console → a person's access: what they hold or held, grant by hand, revoke with a reason. */
export function EntitlementsCard({ userId, name }: { userId: string; name: string }) {
  const api = useApi();
  const list = api.query.useQuery('get', LIST, { params: { path: { userId } } });

  return (
    <Card>
      <CardHeader
        title="Access"
        description="What they hold now and held before. Grants and revocations are recorded in the audit log with your name."
        action={<GrantButton userId={userId} name={name} onDone={() => void list.refetch()} />}
      />
      <CardBody>
        {list.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <p className="text-body-s text-ink-2">{name} holds nothing yet.</p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {list.data.map((e) => (
              <li key={e.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-body text-ink font-semibold">{what(e)}</span>
                    <StatusPill tone={STATE[e.state].tone}>{STATE[e.state].label}</StatusPill>
                  </div>
                  <span className="text-body-s text-ink-2">
                    {formatDateTime(e.startsAt)} to{' '}
                    {e.endsAt ? formatDateTime(e.endsAt) : 'no end date'}
                    {e.quantity != null
                      ? ` · ${Number(e.remaining)} of ${Number(e.quantity)} left`
                      : null}
                  </span>
                  <span className="text-body-s text-ink-2">{origin(e)}</span>
                  {e.revokedAt ? (
                    <span className="text-body-s text-ink-2">
                      Revoked {formatDateTime(e.revokedAt)}: {e.revokedReason}
                    </span>
                  ) : null}
                </div>
                {e.state !== 'Revoked' && e.state !== 'Ended' ? (
                  <RevokeButton entitlement={e} onDone={() => void list.refetch()} />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function GrantButton({
  userId,
  name,
  onDone,
}: {
  userId: string;
  name: string;
  onDone: () => void;
}) {
  const api = useApi();
  const reference = useReferenceData();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('');
  const [quantity, setQuantity] = useState('');
  const [grades, setGrades] = useState<number[]>([]);
  const [endsAt, setEndsAt] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const kind = GRANTS.find((k) => k.key === key);

  function reset() {
    setKey('');
    setQuantity('');
    setGrades([]);
    setEndsAt('');
    setReason('');
    setErrors({});
  }

  async function grant() {
    if (!kind) {
      setErrors({ key: ['Choose what to grant.'] });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await api.fetch.POST(LIST, {
        params: { path: { userId } },
        body: {
          key,
          quantity: kind.counted ? Number(quantity) || null : null,
          grades: kind.gradeScoped && grades.length > 0 ? grades : null,
          startsAt: null,
          endsAt: fromLocalInput(endsAt),
          reason: reason.trim(),
        },
      });
      toast.success(`${kind.label} granted to ${name}`);
      setOpen(false);
      reset();
      onDone();
    } catch (e) {
      if (isApiError(e) && e.isValidation) setErrors(e.fieldErrors);
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      <Button variant="neutral" onClick={() => setOpen(true)}>
        Grant access
      </Button>
      <DialogContent
        title={`Grant access to ${name}`}
        description="For a scholarship, a replacement or a goodwill gesture. It starts now."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void grant()}>
              Grant
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="What" required hint={kind?.hint} error={errors.key?.[0]}>
            <Select
              options={GRANTS.map((k) => ({ value: k.key, label: k.label }))}
              value={key}
              onValueChange={(v) => {
                setKey(v);
                setGrades([]);
              }}
            />
          </Field>
          {kind?.counted ? (
            <Field label="How many" required error={errors.quantity?.[0]} className="w-32">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={1000}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </Field>
          ) : null}
          {kind?.gradeScoped ? (
            <fieldset>
              <legend className="text-body-s text-ink-2">
                Only these grades (leave all unticked for every grade)
              </legend>
              <div className="flex flex-wrap gap-x-4">
                {(reference.data?.grades ?? []).map((gr) => {
                  const n = Number(gr.number);
                  return (
                    <Checkbox
                      key={n}
                      label={gr.name}
                      checked={grades.includes(n)}
                      onCheckedChange={(c) =>
                        setGrades(c === true ? [...grades, n] : grades.filter((x) => x !== n))
                      }
                    />
                  );
                })}
              </div>
              {errors.grades?.[0] ? (
                <p className="text-body-s text-danger" role="alert">
                  {errors.grades[0]}
                </p>
              ) : null}
            </fieldset>
          ) : null}
          <Field
            label="Ends"
            optionalText="optional"
            hint="Your local time. Empty: no end date."
            error={errors.endsAt?.[0]}
          >
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
            />
          </Field>
          <Field
            label="Reason"
            required
            hint="Seen by staff and by the person."
            error={errors.reason?.[0]}
          >
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RevokeButton({
  entitlement,
  onDone,
}: {
  entitlement: EntitlementView;
  onDone: () => void;
}) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function revoke() {
    if (!reason.trim()) {
      setError('Say why you’re revoking it.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST('/api/v1/admin/entitlements/{id}/revoke', {
        params: { path: { id: entitlement.id } },
        body: { reason: reason.trim() },
      });
      toast.success(`${what(entitlement)} revoked`);
      setOpen(false);
      setReason('');
      onDone();
    } catch (e) {
      setError(isApiError(e) ? (e.fieldErrors.reason?.[0] ?? e.message) : userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button variant="neutral" size="sm" onClick={() => setOpen(true)}>
        Revoke
      </Button>
      <DialogContent
        size="sm"
        title={`Revoke ${what(entitlement)}?`}
        description="Access ends now. The record is kept."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="destructive" loading={busy} onClick={() => void revoke()}>
              Revoke
            </Button>
          </>
        }
      >
        <Field label="Reason" hint="Seen by staff and by the person." error={error} required>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={500}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
