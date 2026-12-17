import { StatusPill } from '@/components/ui/display';
import type { components } from '@/lib/api/schema';

export type AccountStatus = components['schemas']['AccountStatus'];
export type InvitationStatus = components['schemas']['InvitationStatus'];

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  Active: 'Active',
  PendingVerification: 'Awaiting email confirmation',
  Suspended: 'Suspended',
  Deactivated: 'Closed',
};

/** One account state = one tone + icon + plain words. */
export function AccountStatusPill({ status }: { status: AccountStatus }) {
  const tone =
    status === 'Active'
      ? 'success'
      : status === 'Suspended'
        ? 'danger'
        : status === 'PendingVerification'
          ? 'warning'
          : 'neutral';
  return <StatusPill tone={tone}>{ACCOUNT_STATUS_LABELS[status]}</StatusPill>;
}

export function InvitationStatusPill({ status }: { status: InvitationStatus }) {
  switch (status) {
    case 'Pending':
      return <StatusPill tone="info">Waiting for them</StatusPill>;
    case 'Expired':
      return <StatusPill tone="warning">Expired</StatusPill>;
    case 'Revoked':
      return <StatusPill tone="neutral">Withdrawn</StatusPill>;
    default:
      return <StatusPill tone="success">Accepted</StatusPill>;
  }
}
