'use client';

import { Download, Paperclip, Search } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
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
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { HistoryButton } from '@/features/audit/history';
import { usePermission, useSession } from '@/lib/session/session-provider';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime, formatKes } from '@/lib/format';
import { durationLabel } from './plan-labels';
import { RefundsCard } from './refunds';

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
export async function save(response: Response, data: unknown, fallback: string) {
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

/** Saves a paid order's receipt PDF. */
export function useReceiptDownload(
  path: '/api/v1/admin/orders/{id}/receipt' | '/api/v1/me/orders/{id}/receipt'
) {
  const api = useApi();
  return async (order: Pick<OrderView, 'id' | 'reference'>) => {
    try {
      const { data, response } = await api.fetch.GET(path, {
        params: { path: { id: order.id } },
        parseAs: 'blob',
      });
      await save(response, data, `Phronesis receipt ${order.reference}.pdf`);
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
  const receipt = useReceiptDownload('/api/v1/admin/orders/{id}/receipt');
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
              <div className="flex flex-wrap gap-2">
                {o.status === 'Paid' ? (
                  <Button
                    variant="secondary"
                    leadingIcon={<Download aria-hidden="true" />}
                    onClick={() => void receipt(o)}
                  >
                    Download receipt
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  leadingIcon={<Download aria-hidden="true" />}
                  onClick={() => void download(o)}
                >
                  Download invoice
                </Button>
              </div>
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
                  {Number(o.amountPaid) > 0 ? (
                    <Row label="Received">
                      {formatKes(o.amountPaid)}
                      {Number(o.balance) > 0 ? ` (${formatKes(o.balance)} still to pay)` : null}
                    </Row>
                  ) : null}
                  {o.settlementNote ? (
                    <Row label="Settled by finance">{o.settlementNote}</Row>
                  ) : null}
                  {Number(o.amountRefunded) > 0 ? (
                    <Row label="Refunded">{formatKes(o.amountRefunded)}</Row>
                  ) : null}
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
            <PaymentsCard order={o} onDecided={() => void order.refetch()} />
            <RefundsCard order={o} onRecorded={() => void order.refetch()} />
          </div>
        </>
      ) : null}
    </>
  );
}

/** The M-PESA payments reported against the order, with any proof attached. */
function PaymentsCard({ order, onDecided }: { order: OrderView; onDecided: () => void }) {
  const api = useApi();
  const { session } = useSession();
  const canDecide = usePermission('payments.confirm');
  const mine = session?.user.id === order.payerId || session?.user.id === order.forUserId;
  const payments = api.query.useQuery('get', '/api/v1/admin/orders/{id}/payments', {
    params: { path: { id: order.id } },
  });
  const decided = () => {
    void payments.refetch();
    onDecided();
  };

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
                    {p.status === 'Submitted' ? ` · check by ${formatDateTime(p.checkBy)}` : null}
                  </span>
                  {p.status === 'Confirmed' && p.confirmedAmount != null ? (
                    <span className="text-body-s text-ink-2">
                      Confirmed {formatKes(p.confirmedAmount)} received
                    </span>
                  ) : null}
                  {p.rejectionReason ? (
                    <span className="text-body-s text-ink-2">Rejected: {p.rejectionReason}</span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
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
                  <HistoryButton kind="payment" id={p.id} name={`payment ${p.code}`} size="sm" />
                  {p.status === 'Submitted' && canDecide && !mine ? (
                    <>
                      <ConfirmPaymentButton payment={p} order={order} onDone={decided} />
                      <RejectPaymentButton payment={p} onDone={decided} />
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

/** Confirm against the Paybill statement: the amount received, and a reason when settling for a different total. */
function ConfirmPaymentButton({
  payment,
  order,
  onDone,
}: {
  payment: PaymentView;
  order: OrderView;
  onDone: () => void;
}) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(Number(payment.amount)));
  const [settle, setSettle] = useState(false);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const received = Number(amount);
  const balance = Number(order.balance);
  const short = Number.isFinite(received) && received > 0 && received < balance;
  const over = Number.isFinite(received) && received > balance;
  const needsReason = over || (short && settle);

  async function confirm() {
    setBusy(true);
    setErrors({});
    try {
      const result = await api.fetch.POST('/api/v1/admin/payments/{id}/confirm', {
        params: { path: { id: payment.id } },
        body: { amount: received, differenceReason: needsReason ? reason.trim() : null },
      });
      toast.success(
        result.data?.status === 'Paid'
          ? `${order.reference} is paid. Access is granted now.`
          : `Part payment recorded. ${formatKes(result.data?.balance ?? 0)} still to pay.`
      );
      setOpen(false);
      onDone();
    } catch (e) {
      if (isApiError(e) && e.isValidation) setErrors(e.fieldErrors);
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button size="sm" onClick={() => setOpen(true)}>
        Confirm
      </Button>
      <DialogContent
        title={`Confirm ${payment.code}?`}
        description={`Check the code on the Paybill statement first. ${formatKes(order.balance)} is owed on ${order.reference}.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void confirm()}>
              Confirm payment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field
            label="Amount received (KES)"
            required
            hint="As shown on the statement."
            error={errors.amount?.[0]}
            className="w-48"
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          {short ? (
            <Checkbox
              label="Accept as payment in full"
              description={`Otherwise it is a part payment and ${formatKes(balance - received)} stays owed.`}
              checked={settle}
              onCheckedChange={(c) => setSettle(c === true)}
            />
          ) : null}
          {needsReason ? (
            <Field
              label="Why the difference is accepted"
              required
              hint={
                over ? 'More than is owed, e.g. a refund is due.' : 'e.g. M-PESA charges deducted.'
              }
              error={errors.differenceReason?.[0]}
            >
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={500}
              />
            </Field>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RejectPaymentButton({ payment, onDone }: { payment: PaymentView; onDone: () => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function reject() {
    if (!reason.trim()) {
      setError('Say why. The payer sees it.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST('/api/v1/admin/payments/{id}/reject', {
        params: { path: { id: payment.id } },
        body: { reason: reason.trim() },
      });
      toast.success(`${payment.code} rejected. The payer is told why.`);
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
      <Button variant="neutral" size="sm" onClick={() => setOpen(true)}>
        Reject
      </Button>
      <DialogContent
        size="sm"
        title={`Reject ${payment.code}?`}
        description="The payer is emailed your reason and can report the payment again."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="destructive" loading={busy} onClick={() => void reject()}>
              Reject payment
            </Button>
          </>
        }
      >
        <Field label="Reason" required hint="Seen by the payer." error={error}>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="e.g. The code isn't on the Paybill statement."
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
