import type { Tone } from '@/components/ui/display';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type DataRequestKind = Schemas['DataRequestKind'];
export type DataRequestStatus = Schemas['DataRequestStatus'];
export type MyDataRequest = Schemas['MyDataRequest'];
export type DataRequestDetail = Schemas['DataRequestDetail'];

export const REQUEST_KINDS: Record<DataRequestKind, string> = {
  Copy: 'Copy of data',
  Deletion: 'Account deletion',
};

const COPY_STATUS: Record<DataRequestStatus, { label: string; tone: Tone }> = {
  Requested: { label: 'Received', tone: 'info' },
  Withdrawn: { label: 'Taken back', tone: 'neutral' },
  Refused: { label: 'Refused', tone: 'danger' },
  Queued: { label: 'Being made', tone: 'info' },
  Running: { label: 'Being made', tone: 'info' },
  Completed: { label: 'Ready', tone: 'success' },
  Failed: { label: 'Couldn’t be made', tone: 'danger' },
  Expired: { label: 'File deleted', tone: 'neutral' },
};

const DELETION_STATUS: Record<DataRequestStatus, { label: string; tone: Tone }> = {
  ...COPY_STATUS,
  Requested: { label: 'Waiting for staff', tone: 'warning' },
  Queued: { label: 'Approved', tone: 'info' },
  Running: { label: 'Being deleted', tone: 'info' },
  Completed: { label: 'Deleted', tone: 'neutral' },
  Failed: { label: 'Couldn’t be done', tone: 'danger' },
};

/** Where a request stands, in words that fit what was asked for. */
export const requestStatus = (r: { kind: DataRequestKind; status: DataRequestStatus }) =>
  (r.kind === 'Copy' ? COPY_STATUS : DELETION_STATUS)[r.status];

/** Waiting its turn or being carried out, so worth looking at again shortly. */
export const underWay = (r: { status: DataRequestStatus }) =>
  r.status === 'Queued' || r.status === 'Running';

export function fileSize(bytes: number | string): string {
  const size = Number(bytes);
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
