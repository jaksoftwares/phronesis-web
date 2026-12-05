'use client';

import { Search } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime, formatKes } from '@/lib/format';

type Item = components['schemas']['PaymentQueueItem'];
type PaymentStatus = components['schemas']['PaymentSubmissionStatus'];

const ANY = 'any';

const STATUS: Record<PaymentStatus, string> = {
  Submitted: 'To check',
  Confirmed: 'Confirmed',
  Rejected: 'Rejected',
};

/** Staff Console → Payments to check: reported M-PESA payments, the longest waiting first. */
export function PaymentsQueue() {
  const api = useApi();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('Submitted');
  const [page, setPage] = useState(1);
  const payments = api.query.useQuery('get', '/api/v1/admin/payments', {
    params: {
      query: {
        search: search || undefined,
        status: status === ANY ? undefined : (status as PaymentStatus),
        page,
        size: 20,
      },
    },
  });
  const pagination = payments.data?.meta.pagination;

  const columns: readonly Column<Item>[] = [
    {
      key: 'reference',
      header: 'Invoice',
      cell: (i) => (
        <NextLink
          href={`/staff/orders/${i.payment.orderId}`}
          className="text-crimson font-mono font-semibold hover:underline"
        >
          {i.reference}
        </NextLink>
      ),
    },
    {
      key: 'payer',
      header: 'Paid by',
      cell: (i) => (
        <div className="flex flex-col">
          <span>{i.payerName}</span>
          {i.forUserId !== i.payerId ? (
            <span className="text-body-s text-ink-3">For {i.forName}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'code',
      header: 'M-PESA code',
      cell: (i) => <span className="font-mono">{i.payment.code}</span>,
    },
    {
      key: 'amount',
      header: 'Reported',
      cell: (i) => (
        <div className="flex flex-col">
          <span className="whitespace-nowrap tabular-nums">{formatKes(i.payment.amount)}</span>
          <span className="text-body-s text-ink-3 whitespace-nowrap">
            {formatKes(i.balance)} owed
          </span>
        </div>
      ),
    },
    {
      key: 'when',
      header: 'Reported',
      cell: (i) => (
        <div className="flex flex-col">
          <span>{formatDateTime(i.payment.submittedAt)}</span>
          {i.payment.status === 'Submitted' ? (
            <span
              className={
                i.overdue ? 'text-body-s text-danger font-semibold' : 'text-body-s text-ink-3'
              }
            >
              {i.overdue ? 'Overdue since ' : 'Check by '}
              {formatDateTime(i.payment.checkBy)}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (i) => (
        <StatusPill
          tone={
            i.payment.status === 'Confirmed'
              ? 'success'
              : i.payment.status === 'Rejected'
                ? 'danger'
                : i.overdue
                  ? 'warning'
                  : 'info'
          }
        >
          {i.overdue && i.payment.status === 'Submitted' ? 'Overdue' : STATUS[i.payment.status]}
        </StatusPill>
      ),
    },
  ];

  const waiting = status === 'Submitted' && !search;
  return (
    <>
      <PageHeader
        title="Payments to check"
        description="M-PESA payments people report. Check each code against the Paybill statement, then confirm or reject it on its order. We aim to check within 4 working hours."
      />
      <form
        role="search"
        className="mb-5 grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
          setPage(1);
        }}
      >
        <Field label="M-PESA code, invoice reference, name or phone">
          <Input
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field label="Status">
          <Select
            options={[
              { value: 'Submitted', label: 'To check' },
              { value: 'Confirmed', label: 'Confirmed' },
              { value: 'Rejected', label: 'Rejected' },
              { value: ANY, label: 'Any status' },
            ]}
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          />
        </Field>
        <Button type="submit" variant="secondary" leadingIcon={<Search aria-hidden="true" />}>
          Search
        </Button>
      </form>
      <DataTable
        caption="Payments"
        captionHidden
        columns={columns}
        rows={payments.data?.data}
        rowKey={(i) => i.payment.id}
        loading={payments.isPending}
        error={payments.isError ? payments.error : undefined}
        onRetry={() => void payments.refetch()}
        empty={
          <EmptyState title={waiting ? 'Nothing to check' : 'No payment matches'}>
            {waiting
              ? 'Every reported payment has been confirmed or rejected.'
              : 'Check the code or reference, or search by part of a name.'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="payments"
            />
          ) : null
        }
      />
    </>
  );
}
