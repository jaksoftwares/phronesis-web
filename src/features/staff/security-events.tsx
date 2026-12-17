'use client';

import NextLink from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { roleName } from '@/lib/roles';

type SecurityEvent = components['schemas']['SecurityEventItem'];

/** Plain words for each event code. A code missing here (added later) shows as itself. */
export const SECURITY_EVENT_LABELS: Record<string, string> = {
  'auth.sign_in_succeeded': 'Signed in',
  'auth.sign_in_failed': 'Wrong password',
  'auth.sign_in_refused': 'Sign-in refused (account not active)',
  'auth.account_locked': 'Signing in paused after too many wrong attempts',
  'auth.sign_in_while_locked': 'Tried to sign in while paused',
  'auth.signed_out': 'Signed out',
  'auth.refresh_token_reused': 'Stolen session detected and ended',
  'auth.sessions_revoked': 'Signed out of devices',
  'auth.session_revoked': 'Signed out one device',
  'auth.password_reset_requested': 'Asked to reset password',
  'auth.password_reset': 'Password reset by email link',
  'auth.password_changed': 'Password changed',
  'auth.password_change_failed': 'Wrong current password when changing password',
  'auth.mfa_challenge_issued': 'Asked for a two-step code',
  'auth.mfa_code_failed': 'Wrong two-step code',
  'auth.mfa_set_up_refused': 'Wrong password when setting up two-step verification',
  'auth.mfa_enabled': 'Two-step verification turned on',
  'auth.mfa_disabled': 'Two-step verification turned off',
  'auth.mfa_reset_by_staff': 'Two-step verification reset by staff',
  'auth.recovery_code_used': 'Recovery code used',
  'auth.recovery_codes_regenerated': 'New recovery codes made',
  'auth.email_change_requested': 'Asked to change email address',
  'auth.email_change_failed': 'Wrong password when changing email address',
  'auth.email_changed': 'Email address changed',
  'auth.email_change_undone': 'Email change undone from the previous address',
  'access.role_granted': 'Role given',
  'access.role_removed': 'Role taken away',
  'account.suspended': 'Account suspended',
  'account.reactivated': 'Account reactivated',
  'account.staff_invitation_accepted': 'Joined as staff (invitation accepted)',
};

export function eventLabel(type: string): string {
  return SECURITY_EVENT_LABELS[type] ?? type;
}

const SIGN_OUT_REASONS: Record<string, string> = {
  SignedOut: 'They signed out',
  TokenReuse: 'Stolen session detected',
  AccountStatusChanged: 'Account no longer active',
  PasswordChanged: 'Password changed',
  RevokedByUser: 'By the account holder',
  RevokedByStaff: 'By staff',
  EmailChangeUndone: 'Email change undone',
};

const REFUSALS: Record<string, string> = {
  'auth.email_not_verified': 'Email address not confirmed yet',
  'auth.account_suspended': 'Account suspended',
};

/** Extra detail worth showing, in plain words. Internal identifiers are left out. */
export function eventDetail(event: Pick<SecurityEvent, 'type' | 'detail'>): string | null {
  const d = event.detail;
  if (!d) return null;
  switch (event.type) {
    case 'access.role_granted':
    case 'access.role_removed':
      return roleName(d);
    case 'auth.sessions_revoked':
      return SIGN_OUT_REASONS[d] ?? null;
    case 'auth.sign_in_failed':
      return d === 'unknown_account' ? 'No account with that address' : null;
    case 'auth.sign_in_refused':
      return REFUSALS[d] ?? null;
    case 'auth.recovery_code_used':
      return d;
    default:
      return null;
  }
}

const columns: readonly Column<SecurityEvent>[] = [
  {
    key: 'when',
    header: 'When',
    cell: (e) => <span className="whitespace-nowrap">{formatDateTime(e.occurredAt)}</span>,
  },
  {
    key: 'event',
    header: 'Event',
    cell: (e) => (
      <div className="flex flex-col">
        <span className="text-ink">{eventLabel(e.type)}</span>
        {eventDetail(e) ? <span className="text-body-s text-ink-3">{eventDetail(e)}</span> : null}
      </div>
    ),
  },
  {
    key: 'person',
    header: 'Account',
    cell: (e) =>
      e.userId && e.userName ? (
        <div className="flex flex-col">
          <NextLink
            href={`/staff/users/${e.userId}`}
            className="text-crimson font-semibold hover:underline"
          >
            {e.userName}
          </NextLink>
          <span className="text-body-s text-ink-3 break-all">{e.userEmail}</span>
        </div>
      ) : (
        <span className="text-ink-3">No account</span>
      ),
  },
  {
    key: 'where',
    header: 'Device and address',
    cell: (e) => (
      <div className="flex flex-col">
        <span>{e.device}</span>
        {e.ipAddress ? <span className="text-body-s text-ink-3">{e.ipAddress}</span> : null}
      </div>
    ),
  },
];

/** Staff Console → security events, newest first. Opened with ?user=<id> from a person's page. */
export function SecurityEvents() {
  const api = useApi();
  const userId = useSearchParams().get('user') ?? undefined;
  const [type, setType] = useState('any');
  const [page, setPage] = useState(1);
  const types = api.query.useQuery('get', '/api/v1/admin/security-events/types');
  const events = api.query.useQuery('get', '/api/v1/admin/security-events', {
    params: { query: { userId, type: type === 'any' ? undefined : type, page, size: 25 } },
  });
  const pagination = events.data?.meta.pagination;
  const person = userId ? events.data?.data.find((e) => e.userId === userId)?.userName : undefined;

  const options = [
    { value: 'any', label: 'All events' },
    ...(types.data ?? [])
      .map((t) => ({ value: t, label: eventLabel(t) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];

  return (
    <>
      <PageHeader
        title="Security events"
        description={
          userId ? (
            <>
              Showing events for {person ?? 'one account'}.{' '}
              <NextLink
                href="/staff/security"
                className="text-crimson font-semibold hover:underline"
              >
                Show everyone
              </NextLink>
            </>
          ) : (
            'Sign-ins, lockouts, password and two-step changes, and role changes, newest first.'
          )
        }
      />
      <div className="mb-5 max-w-sm">
        <Field label="Event">
          <Select
            options={options}
            value={type}
            onValueChange={(v) => {
              setType(v);
              setPage(1);
            }}
          />
        </Field>
      </div>
      <DataTable
        caption="Security events"
        columns={columns}
        rows={events.data?.data}
        rowKey={(e) => e.id}
        loading={events.isPending}
        error={events.isError ? events.error : undefined}
        onRetry={() => void events.refetch()}
        empty={<EmptyState title="No events">Nothing has been recorded that matches.</EmptyState>}
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="events"
            />
          ) : null
        }
      />
    </>
  );
}
