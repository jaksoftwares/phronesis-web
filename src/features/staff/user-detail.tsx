'use client';

import { X } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime } from '@/lib/format';
import { roleName, STAFF_ROLES } from '@/lib/roles';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';
import { HistoryButton } from '@/features/audit/history';
import { EntitlementsCard } from '@/features/commerce/entitlements';
import { SubscriptionsCard } from '@/features/commerce/subscriptions';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { PersonRestrictionsCard } from '@/features/safeguarding/staff-restrictions';
import { AccountStatusPill } from './staff-labels';
import { TeacherStandingCard } from './teacher-standing';

type UserDetailResponse = components['schemas']['UserDetailResponse'];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-body-s text-ink-3 font-semibold">{label}</dt>
      <dd className="text-body text-ink min-w-0">{children}</dd>
    </>
  );
}

/** Staff Console → one account, with the actions the viewer may take. */
export function UserDetail({ id }: { id: string }) {
  const api = useApi();
  const user = api.query.useQuery('get', '/api/v1/admin/users/{id}', { params: { path: { id } } });

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Users', href: '/staff/users' },
          { label: user.data?.displayName ?? 'Account' },
        ]}
      />
      {user.isPending ? (
        <Skeleton className="mt-6 h-64 w-full max-w-3xl" />
      ) : user.isError ? (
        <ErrorState error={user.error} onRetry={() => void user.refetch()} />
      ) : (
        <Details user={user.data} onChanged={() => void user.refetch()} />
      )}
    </>
  );
}

function Details({ user, onChanged }: { user: UserDetailResponse; onChanged: () => void }) {
  const { session } = useSession();
  const features = useEnabledFeatures();
  const a = user.actions;
  const anyAction = a.canSuspend || a.canReactivate || a.canResetTwoStep;

  return (
    <>
      <PageHeader
        title={user.displayName}
        description={user.email}
        actions={
          user.roles.includes('teacher') ? (
            <HistoryButton kind="teacher" id={user.id} name={user.displayName} />
          ) : null
        }
      />
      <div className="flex max-w-3xl flex-col gap-6">
        <Card>
          <CardHeader title="Account" />
          <CardBody>
            <dl className="grid gap-4 sm:grid-cols-[11rem_1fr]">
              <Row label="Status">
                <div className="flex flex-col items-start gap-1">
                  <AccountStatusPill status={user.status} />
                  {user.statusReason ? (
                    <span className="text-body-s text-ink-2">
                      Reason: {user.statusReason}
                      {user.statusChangedAt ? ` (${formatDate(user.statusChangedAt)})` : null}
                    </span>
                  ) : null}
                </div>
              </Row>
              <Row label="Email confirmed">
                {user.emailVerifiedAt ? formatDate(user.emailVerifiedAt) : 'Not yet'}
              </Row>
              <Row label="Last signed in">
                {user.lastSignInAt ? formatDateTime(user.lastSignInAt) : 'Never'}
              </Row>
              <Row label="Signed in on">
                {Number(user.activeSessions) === 1 ? '1 device' : `${user.activeSessions} devices`}
              </Row>
              <Row label="Two-step verification">{user.twoStepEnabled ? 'On' : 'Off'}</Row>
              {user.staff ? (
                <>
                  <Row label="Department">{user.staff.departmentName ?? 'None'}</Row>
                  <Row label="Job title">{user.staff.jobTitle ?? 'None'}</Row>
                  <Row label="Staff since">{formatDate(user.staff.joinedAt)}</Row>
                </>
              ) : null}
            </dl>
          </CardBody>
        </Card>

        <RolesCard user={user} onChanged={onChanged} />

        {user.roles.includes('teacher') &&
        can(session, 'teachers.manage') &&
        features.has('teacher-applications') ? (
          <TeacherStandingCard userId={user.id} />
        ) : null}

        {can(session, 'subscriptions.manage') ? (
          <SubscriptionsCard userId={user.id} name={user.displayName} />
        ) : null}

        {can(session, 'entitlements.manage') ? (
          <EntitlementsCard userId={user.id} name={user.displayName} />
        ) : null}

        {can(session, 'safeguarding.restrict') ? (
          <PersonRestrictionsCard person={{ id: user.id, name: user.displayName }} />
        ) : null}

        {can(session, 'safeguarding.concerns') ? (
          <p>
            <NextLink
              href={`/staff/concerns?about=${user.id}`}
              className="text-crimson font-semibold hover:underline"
            >
              See concerns about {user.displayName}
            </NextLink>
          </p>
        ) : null}

        {can(session, 'audit.view') ? (
          <p>
            <NextLink
              href={`/staff/audit?actor=${user.id}`}
              className="text-crimson font-semibold hover:underline"
            >
              See what {user.displayName} did
            </NextLink>
          </p>
        ) : null}

        {can(session, 'security.view_events') ? (
          <p>
            <NextLink
              href={`/staff/security?user=${user.id}`}
              className="text-crimson font-semibold hover:underline"
            >
              See {user.displayName}&apos;s security events
            </NextLink>
          </p>
        ) : null}

        {anyAction ? (
          <Card>
            <CardHeader
              title="Actions"
              description="Each action is recorded in the audit log with your name."
            />
            <CardBody className="flex flex-wrap gap-3">
              {a.canSuspend ? <SuspendButton user={user} onDone={onChanged} /> : null}
              {a.canReactivate ? <ReactivateButton user={user} onDone={onChanged} /> : null}
              {a.canResetTwoStep ? <ResetTwoStepButton user={user} onDone={onChanged} /> : null}
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}

function RolesCard({ user, onChanged }: { user: UserDetailResponse; onChanged: () => void }) {
  const api = useApi();
  const [adding, setAdding] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const grantable = STAFF_ROLES.filter((r) => user.actions.rolesCanGrant.includes(r));

  async function add() {
    if (!adding) return;
    setBusy(true);
    try {
      await api.fetch.POST('/api/v1/admin/users/{id}/roles', {
        params: { path: { id: user.id } },
        body: { role: adding },
      });
      toast.success(`${roleName(adding)} role given to ${user.displayName}`);
      setAdding('');
      onChanged();
    } catch (e) {
      toast.error("The role wasn't given", userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Roles"
        description={
          user.staff
            ? 'Taking a role away signs the person out everywhere, so the change applies at once.'
            : 'This person is not a member of staff, so staff roles cannot be given to them.'
        }
      />
      <CardBody className="flex flex-col gap-5">
        {user.roles.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label="Roles held">
            {user.roles.map((role) => (
              <li key={role} className="flex items-center gap-1">
                <Badge>{roleName(role)}</Badge>
                {user.actions.rolesCanRemove.includes(role) ? (
                  <button
                    type="button"
                    className="text-ink-3 hover:text-danger flex size-11 items-center justify-center rounded-md"
                    aria-label={`Take away the ${roleName(role)} role`}
                    onClick={() => setRemoving(role)}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-ink-2">No roles.</p>
        )}
        {grantable.length > 0 ? (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Give a role" className="min-w-56">
              <Select
                options={grantable.map((r) => ({ value: r, label: roleName(r) }))}
                value={adding}
                onValueChange={setAdding}
                placeholder="Choose a role…"
              />
            </Field>
            <Button
              variant="secondary"
              onClick={() => void add()}
              loading={busy}
              disabled={!adding}
            >
              Give role
            </Button>
          </div>
        ) : null}
        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(open) => !open && setRemoving(null)}
          title={`Take away the ${removing ? roleName(removing) : ''} role?`}
          description={`${user.displayName} will be signed out on every device and will lose what this role allows.`}
          confirmLabel="Take it away"
          tone="destructive"
          onConfirm={async () => {
            if (!removing) return;
            try {
              await api.fetch.DELETE('/api/v1/admin/users/{id}/roles/{role}', {
                params: { path: { id: user.id, role: removing } },
              });
              toast.success(`${roleName(removing)} role taken away`);
              onChanged();
            } catch (e) {
              toast.error("The role wasn't taken away", userMessage(e));
              throw e;
            }
          }}
        />
      </CardBody>
    </Card>
  );
}

function SuspendButton({ user, onDone }: { user: UserDetailResponse; onDone: () => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function suspend() {
    if (!reason.trim()) {
      setError('Give a reason. The account holder doesn’t see it; other staff do.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST('/api/v1/admin/users/{id}/suspend', {
        params: { path: { id: user.id } },
        body: { reason: reason.trim() },
      });
      toast.success(`${user.displayName} is suspended`);
      setOpen(false);
      onDone();
    } catch (e) {
      setError(isApiError(e) ? (e.fieldErrors.reason?.[0] ?? e.message) : userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Suspend account
      </Button>
      <DialogContent
        size="sm"
        title={`Suspend ${user.displayName}?`}
        description="They are signed out everywhere and can't sign in until the account is reactivated."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="destructive" loading={busy} onClick={() => void suspend()}>
              Suspend
            </Button>
          </>
        }
      >
        <Field label="Reason" hint="Seen by staff only." error={error} required>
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

function ReactivateButton({ user, onDone }: { user: UserDetailResponse; onDone: () => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Reactivate account
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Reactivate ${user.displayName}?`}
        description="They will be able to sign in again."
        confirmLabel="Reactivate"
        onConfirm={async () => {
          try {
            await api.fetch.POST('/api/v1/admin/users/{id}/reactivate', {
              params: { path: { id: user.id } },
            });
            toast.success(`${user.displayName} is active again`);
            onDone();
          } catch (e) {
            toast.error("The account wasn't reactivated", userMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}

function ResetTwoStepButton({ user, onDone }: { user: UserDetailResponse; onDone: () => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="neutral" onClick={() => setOpen(true)}>
        Reset two-step verification
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Reset two-step verification?"
        description={`Only do this after confirming it's really ${user.displayName} asking, for example by phone. Their authenticator app stops working, they are signed out everywhere, and they set it up again when they next sign in. They will get an email about it.`}
        confirmLabel="Reset it"
        tone="destructive"
        onConfirm={async () => {
          try {
            await api.fetch.POST('/api/v1/admin/users/{id}/two-step/reset', {
              params: { path: { id: user.id } },
            });
            toast.success('Two-step verification reset');
            onDone();
          } catch (e) {
            toast.error("Two-step verification wasn't reset", userMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}
