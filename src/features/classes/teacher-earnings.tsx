'use client';

import { PageHeader } from '@/components/layout/app-shell';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { DataTable, type Column } from '@/components/ui/table';
import { ErrorState } from '@/components/ui/states';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime, formatKes } from '@/lib/format';
import { CLASS_KINDS, durationText, EARNING_STATUS } from './classes';

type Line = components['schemas']['EarningLineView'];
type Payout = components['schemas']['PayoutView'];

/** What each line says the teacher earned, gross, fee and net. Shared with the Staff Console. */
export const EARNING_COLUMNS: readonly Column<Line>[] = [
  {
    key: 'class',
    header: 'Class',
    cell: (l) => (
      <div className="flex flex-col">
        <span className="text-ink font-semibold">{l.title}</span>
        <span className="text-body-s text-ink-2">
          {l.kind === 'Adjustment' ? 'Adjustment' : CLASS_KINDS[l.classKind]} ·{' '}
          {formatDateTime(l.sessionStartsAt)}
        </span>
        {l.note ? <span className="text-body-s text-ink-3">{l.note}</span> : null}
      </div>
    ),
  },
  {
    key: 'size',
    header: 'Length · learners',
    cell: (l) => `${durationText(Number(l.minutes))} · ${Number(l.learners)}`,
  },
  { key: 'gross', header: 'Gross', align: 'end', cell: (l) => formatKes(l.gross) },
  { key: 'fee', header: 'Platform fee', align: 'end', cell: (l) => formatKes(l.fee) },
  {
    key: 'net',
    header: 'You earn',
    align: 'end',
    cell: (l) => <span className="font-semibold">{formatKes(l.net)}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    cell: (l) => (
      <StatusPill tone={EARNING_STATUS[l.status].tone}>{EARNING_STATUS[l.status].label}</StatusPill>
    ),
  },
];

export const PAYOUT_COLUMNS: readonly Column<Payout>[] = [
  { key: 'paidOn', header: 'Paid on', cell: (p) => formatDate(`${p.paidOn}T12:00:00+03:00`) },
  {
    key: 'amount',
    header: 'Amount',
    align: 'end',
    cell: (p) => <span className="font-semibold">{formatKes(p.amount)}</span>,
  },
  {
    key: 'reference',
    header: 'Reference',
    cell: (p) => <span className="font-mono">{p.reference}</span>,
  },
  {
    key: 'covers',
    header: 'Covers',
    cell: (p) => `${Number(p.lines)} lines to ${formatDate(`${p.through}T12:00:00+03:00`)}`,
  },
];

/** Teacher Arena → Earnings: what the teacher is owed, what is waiting for rates, and payouts made. */
export function TeacherEarnings() {
  const api = useApi();
  const earnings = api.query.useQuery('get', '/api/v1/teacher/earnings');

  return (
    <>
      <PageHeader
        title="Earnings"
        description="One-to-one classes earn whenever the learner's credit is used. Group classes earn a base rate plus an amount for each learner who attends. Finance pays out what is owed and records it here."
      />
      {earnings.isPending ? (
        <Skeleton className="h-96 w-full max-w-5xl" />
      ) : earnings.isError ? (
        <ErrorState error={earnings.error} onRetry={() => void earnings.refetch()} />
      ) : (
        <div className="flex max-w-5xl flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Figure label="Owed to you" value={formatKes(earnings.data.owed)} />
            <Figure label="Paid so far" value={formatKes(earnings.data.paidTotal)} />
            <Figure label="Waiting for rates" value={String(Number(earnings.data.pending))} />
          </div>
          {Number(earnings.data.pending) > 0 ? (
            <Alert tone="info">
              Some classes are waiting for finance to set rates. They are priced as soon as rates
              are set.
            </Alert>
          ) : null}
          <DataTable
            caption="Classes and adjustments"
            columns={EARNING_COLUMNS}
            rows={earnings.data.lines}
            rowKey={(l) => l.id}
            empty="Classes you teach appear here once attendance is marked."
          />
          <Card>
            <CardHeader title="Payouts" />
            <CardBody>
              <DataTable
                caption="Payouts"
                captionHidden
                columns={PAYOUT_COLUMNS}
                rows={earnings.data.payouts}
                rowKey={(p) => p.id}
                empty="No payouts yet."
              />
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}

export function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-line bg-paper flex flex-col gap-1 rounded-lg border px-5 py-4">
      <span className="text-body-s text-ink-2">{label}</span>
      <span className="font-heading text-h2 text-ink font-semibold">{value}</span>
    </div>
  );
}
