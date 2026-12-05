'use client';

import { Download, Paperclip, Search } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime, formatKes } from '@/lib/format';
import { durationLabel } from './plans';

type OrderView = components['schemas']['OrderView'];
type OrderStatus = components['schemas']['OrderStatus'];
type PaymentView = components['schemas']['PaymentSubmissionView'];
type PaymentStatus = components['schemas']['PaymentSubmissionStatus'];

const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  Submitted: { label: 'To check', tone: 'info' },
  Confirmed: { label: 'Confirmed', tone: 'success' },
  Rejected: { label: 'Rejected', tone: 'danger' },
};

const ANY = 'any';

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone }> = {
  AwaitingPayment: { label: 'Awaiting payment', tone: 'warning' },
  AwaitingConfirmation: { label: 'Payment to check', tone: 'info' },
  Paid: { label: 'Paid', tone: 'success' },
  Expired: { label: 'Expired', tone: 'neutral' },
  Cancelled: { label: 'Cancelled', tone: 'neutral' },
};

function what(o: OrderView): string {
  return o.items.map((i) => i.description).join(', ');
}

/** Saves a file the API sends (signed in, so fetched rather than linked). */
async function save(response: Response, data: unknown, fallback: string) {
  const name =
    /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(
      response.headers.get('content-disposition') ?? ''
    )?.[1] ?? fallback;
  const url = URL.createObjectURL(data as Blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = decodeURIComponent(name);
  link.click();
  URL.revokeObjectURL(url);
}

/** Saves an invoice PDF. */
export function useInvoiceDownload(
  path: '/api/v1/admin/orders/{id}/invoice' | '/api/v1/me/orders/{id}/invoice'
) {
  const api = useApi();
  return async (order: Pick<OrderView, 'id' | 'reference'>) => {
    try {
      const { data, response } = await api.fetch.GET(path, {
        params: { path: { id: order.id } },
        parseAs: 'blob',
      });
      await save(response, data, `Phronesis invoice ${order.reference}.pdf`);
    } catch (e) {
      toast.error(userMessage(e));
    }
  };
}

/** Staff Console → Orders: every order and its invoice, by reference, payer or recipient. */
export function OrdersList() {
  const api = useApi();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ANY);
  const [page, setPage] = useState(1);
  const orders = api.query.useQuery('get', '/api/v1/admin/orders', {
    params: {
      query: {
        search: search || undefined,
        status: status === ANY ? undefined : (status as OrderStatus),
        page,
        size: 20,
      },
    },
  });
  const pagination = orders.data?.meta.pagination;

  const columns: readonly Column<OrderView>[] = [
    {
      key: 'reference',
      header: 'Invoice',
      cell: (o) => (
        <NextLink
          href={`/staff/orders/${o.id}`}
          className="text-crimson font-mono font-semibold hover:underline"
        >
          {o.reference}
        </NextLink>
      ),
    },
    {
      key: 'payer',
      header: 'Paid by',
      cell: (o) => (
        <div className="flex flex-col">
          <span>{o.payerName}</span>
          {o.forUserId !== o.payerId ? (
            <span className="text-body-s text-ink-3">For {o.forName}</span>
          ) : null}
        </div>
      ),
    },
    { key: 'what', header: 'For', cell: what },
    {
      key: 'total',
      header: 'Amount',
      cell: (o) => <span className="whitespace-nowrap tabular-nums">{formatKes(o.total)}</span>,
    },
    { key: 'issued', header: 'Issued', cell: (o) => formatDateTime(o.issuedAt) },
    {
      key: 'status',
      header: 'Status',
      cell: (o) => (
        <StatusPill tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</StatusPill>
      ),
    },
  ];

  const filtered = Boolean(search) || status !== ANY;
  return (
    <>
      <PageHeader
        title="Orders"
        description="Every order and its invoice. Payers use the invoice reference as the M-PESA account number."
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
        <Field label="Invoice reference, name or email">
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
              { value: ANY, label: 'Any status' },
              ...(Object.keys(ORDER_STATUS) as OrderStatus[]).map((s) => ({
                value: s,
                label: ORDER_STATUS[s].label,
              })),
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
        caption="Orders"
        captionHidden
        columns={columns}
        rows={orders.data?.data}
        rowKey={(o) => o.id}
        loading={orders.isPending}
        error={orders.isError ? orders.error : undefined}
        onRetry={() => void orders.refetch()}
        empty={
          <EmptyState title={filtered ? 'No order matches' : 'No orders yet'}>
            {filtered
              ? 'Check the reference, e.g. PHX-10001, or search by part of a name or email.'
              : 'Orders appear here when someone buys a plan.'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="orders"
            />
          ) : null
        }
      />
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-body-s text-ink-2 font-semibold">{label}</dt>
      <dd className="text-body text-ink">{children}</dd>
    </>
  );
}

/** Staff Console → Orders → one order: who, what, when, and the invoice PDF. */
export function OrderDetail({ id }: { id: string }) {
  const api = useApi();
  const order = api.query.useQuery('get', '/api/v1/admin/orders/{id}', {
    params: { path: { id } },
  });
  const download = useInvoiceDownload('/api/v1/admin/orders/{id}/invoice');
  const o = order.data;

  return (
    <>
      <Breadcrumbs
        items={[{ label: 'Orders', href: '/staff/orders' }, { label: o?.reference ?? 'Order' }]}
      />
      {order.isPending ? (
        <Skeleton className="mt-6 h-64 w-full max-w-3xl" />
      ) : order.isError ? (
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
      ) : o ? (
        <>
          <PageHeader
            title={`Invoice ${o.reference}`}
            actions={
              <Button
                variant="secondary"
                leadingIcon={<Download aria-hidden="true" />}
                onClick={() => void download(o)}
              >
                Download invoice
              </Button>
            }
          />
          <div className="flex max-w-3xl flex-col gap-6">
            <Card>
              <CardHeader title="Order" />
              <CardBody>
                <dl className="grid gap-4 sm:grid-cols-[11rem_1fr]">
                  <Row label="Status">
                    <StatusPill tone={ORDER_STATUS[o.status].tone}>
                      {ORDER_STATUS[o.status].label}
                    </StatusPill>
                  </Row>
                  <Row label="Paid by">{o.payerName}</Row>
                  {o.forUserId !== o.payerId ? <Row label="For">{o.forName}</Row> : null}
                  <Row label="Issued">{formatDateTime(o.issuedAt)}</Row>
                  <Row label={o.status === 'AwaitingPayment' ? 'Pay by' : 'Was due'}>
                    {formatDateTime(o.dueAt)}
                  </Row>
                  {o.paidAt ? <Row label="Paid">{formatDateTime(o.paidAt)}</Row> : null}
                  {o.closedAt && o.status !== 'Paid' ? (
                    <Row label={o.status === 'Cancelled' ? 'Cancelled' : 'Expired'}>
                      {formatDateTime(o.closedAt)}
                    </Row>
                  ) : null}
                  {o.pay ? (
                    <Row label="M-PESA">
                      Paybill {o.pay.paybillNumber}, account {o.pay.account}
                    </Row>
                  ) : null}
                </dl>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Items" />
              <CardBody>
                <ul className="divide-line flex flex-col divide-y">
                  {o.items.map((i) => (
                    <li key={i.code} className="flex flex-wrap justify-between gap-3 py-2">
                      <span>
                        <span className="font-semibold">{i.description}</span>
                        {i.duration ? (
                          <span className="text-ink-2"> · {durationLabel(i.duration)}</span>
                        ) : null}
                        {Number(i.quantity) > 1 ? (
                          <span className="text-ink-2"> × {Number(i.quantity)}</span>
                        ) : null}
                      </span>
                      <span className="tabular-nums">{formatKes(i.total)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-3 py-2 font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">{formatKes(o.total)}</span>
                  </li>
                </ul>
              </CardBody>
            </Card>
            <PaymentsCard orderId={o.id} />
          </div>
        </>
      ) : null}
    </>
  );
}

/** The M-PESA payments reported against the order, with any proof attached. */
function PaymentsCard({ orderId }: { orderId: string }) {
  const api = useApi();
  const payments = api.query.useQuery('get', '/api/v1/admin/orders/{id}/payments', {
    params: { path: { id: orderId } },
  });

  async function openProof(p: PaymentView) {
    try {
      const { data, response } = await api.fetch.GET('/api/v1/admin/payments/{id}/proof', {
        params: { path: { id: p.id } },
        parseAs: 'blob',
      });
      await save(response, data, p.proofName ?? `Proof ${p.code}`);
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader
        title="Payments reported"
        description="Check each M-PESA code against the Paybill statement."
      />
      <CardBody>
        {payments.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : payments.isError ? (
          <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />
        ) : payments.data.length === 0 ? (
          <p className="text-body-s text-ink-2">No payment reported yet.</p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {payments.data.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{p.code}</span>
                    <StatusPill tone={PAYMENT_STATUS[p.status].tone}>
                      {PAYMENT_STATUS[p.status].label}
                    </StatusPill>
                  </div>
                  <span className="text-body-s text-ink-2">
                    {formatKes(p.amount)} from {p.phone}, paid {formatDateTime(p.paidAt)}
                  </span>
                  <span className="text-body-s text-ink-3">
                    Reported {formatDateTime(p.submittedAt)}
                  </span>
                </div>
                {p.proofName ? (
                  <Button
                    variant="neutral"
                    size="sm"
                    leadingIcon={<Paperclip aria-hidden="true" />}
                    onClick={() => void openProof(p)}
                  >
                    Open proof
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
