'use client';

import { Download } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  Alert,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FileUpload } from '@/components/ui/file-upload';
import { Input } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime, formatKes, normaliseCode } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { ORDER_STATUS, useInvoiceDownload, useReceiptDownload } from './orders';
import { durationLabel } from './plan-labels';

type OrderView = components['schemas']['OrderView'];
type PaymentView = components['schemas']['PaymentSubmissionView'];
type PaymentStatus = components['schemas']['PaymentSubmissionStatus'];

/** How a payment stands, as the payer reads it. */
const PAYMENT: Record<PaymentStatus, { label: string; tone: Tone }> = {
  Submitted: { label: 'Being checked', tone: 'info' },
  Confirmed: { label: 'Confirmed', tone: 'success' },
  Rejected: { label: 'Not accepted', tone: 'danger' },
};

const PROOF_TYPES = ['.pdf', '.png', '.jpg', '.jpeg'] as const;
const PROOF_MAX = 5 * 1024 * 1024;

/** Now in Nairobi, as a datetime-local value ("2026-12-07T09:30"). */
function nowInNairobi(): string {
  return new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 16);
}

/** Papers, bundles or marking schemes from the exam papers store. */
function isStoreOrder(o: OrderView): boolean {
  return o.items.some((i) => i.type === 'StoreProduct' || i.type === 'MarkingScheme');
}

function what(o: OrderView): string {
  return o.items.map((i) => i.description).join(', ');
}

/** Account → Orders and payments: what you bought or was bought for you, newest first. */
export function MyOrders() {
  const api = useApi();
  const { session } = useSession();
  const orders = api.query.useQuery('get', '/api/v1/me/orders');
  const me = session?.user.id;
  const plansOpen = useEnabledFeatures().has('plans');

  return (
    <>
      <PageHeader
        title="Orders and payments"
        description="Your invoices, how each was paid, and receipts."
      />
      {orders.isPending ? (
        <Skeleton className="h-48 w-full max-w-3xl" />
      ) : orders.isError ? (
        <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
      ) : orders.data.length === 0 ? (
        <EmptyState
          title="No orders yet"
          action={
            <Button asChild>
              {plansOpen ? (
                <NextLink href="/plans">See plans</NextLink>
              ) : (
                <NextLink href="/exams">Browse exam papers</NextLink>
              )}
            </Button>
          }
        >
          {plansOpen
            ? 'Choose a plan to get an invoice you can pay on M-PESA.'
            : 'Check out your cart to get an invoice you can pay on M-PESA.'}
        </EmptyState>
      ) : (
        <ul className="divide-line border-line bg-paper flex max-w-3xl flex-col divide-y rounded-lg border">
          {orders.data.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex min-w-0 flex-col gap-1">
                <NextLink
                  href={`/account/orders/${o.id}`}
                  className="text-crimson font-semibold hover:underline"
                >
                  <span className="font-mono">{o.reference}</span> · {what(o)}
                </NextLink>
                <span className="text-body-s text-ink-2">
                  {o.forUserId !== me ? `For ${o.forName} · ` : null}
                  {o.payerId !== me ? `Paid by ${o.payerName} · ` : null}
                  Issued {formatDateTime(o.issuedAt)}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular-nums">{formatKes(o.total)}</span>
                <StatusPill tone={ORDER_STATUS[o.status].tone}>
                  {ORDER_STATUS[o.status].label}
                </StatusPill>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Account → one order: how to pay it, reporting the payment, and how it stands. */
export function MyOrder({ id }: { id: string }) {
  const api = useApi();
  const { session } = useSession();
  const order = api.query.useQuery('get', '/api/v1/me/orders/{id}', {
    params: { path: { id } },
  });
  const payments = api.query.useQuery('get', '/api/v1/me/orders/{id}/payments', {
    params: { path: { id } },
  });
  const invoice = useInvoiceDownload('/api/v1/me/orders/{id}/invoice');
  const receipt = useReceiptDownload('/api/v1/me/orders/{id}/receipt');
  const [cancelling, setCancelling] = useState(false);
  const o = order.data;
  const refresh = () => {
    void order.refetch();
    void payments.refetch();
  };

  async function cancel() {
    try {
      await api.fetch.POST('/api/v1/me/orders/{id}/cancel', { params: { path: { id } } });
      toast.success('Order cancelled.');
      refresh();
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Orders and payments', href: '/account/orders' },
          { label: o?.reference ?? 'Order' },
        ]}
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
                  onClick={() => void invoice(o)}
                >
                  Download invoice
                </Button>
              </div>
            }
          />
          <div className="flex max-w-3xl flex-col gap-6">
            <Standing order={o} payments={payments.data ?? []} />
            {o.pay ? <HowToPay order={o} /> : null}
            {o.status === 'AwaitingPayment' ||
            o.status === 'AwaitingConfirmation' ||
            o.status === 'Expired' ? (
              <ReportPayment order={o} onReported={refresh} />
            ) : null}
            <Summary order={o} meId={session?.user.id} />
            <ReportedPayments
              payments={payments.data}
              loading={payments.isPending}
              error={payments.isError ? payments.error : undefined}
              onRetry={() => void payments.refetch()}
            />
            {o.status === 'AwaitingPayment' && o.payerId === session?.user.id ? (
              <div>
                <Button variant="neutral" onClick={() => setCancelling(true)}>
                  Cancel this order
                </Button>
                <ConfirmDialog
                  open={cancelling}
                  onOpenChange={setCancelling}
                  title={`Cancel ${o.reference}?`}
                  description="Only if you haven't paid. If you already paid, report the payment instead."
                  confirmLabel="Cancel order"
                  cancelLabel="Keep it"
                  tone="destructive"
                  onConfirm={cancel}
                />
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}

/** What is happening with the order now, in a sentence. */
function Standing({ order: o, payments }: { order: OrderView; payments: readonly PaymentView[] }) {
  const checking = payments.find((p) => p.status === 'Submitted');
  const rejected = payments.find((p) => p.status === 'Rejected');
  switch (o.status) {
    case 'Paid':
      return (
        <Alert tone="success" title={`Paid on ${formatDateTime(o.paidAt ?? o.issuedAt)}`}>
          {isStoreOrder(o) ? (
            <>
              Your papers are ready in <TextLink href="/account/purchases">My papers</TextLink>.
            </>
          ) : (
            <>
              Access has started. See it under{' '}
              <TextLink href="/account/subscriptions">Subscriptions</TextLink>.
            </>
          )}
          {o.settlementNote ? ` Finance note: ${o.settlementNote}` : null}
        </Alert>
      );
    case 'AwaitingConfirmation':
      return (
        <Alert tone="info" title="We're checking your payment">
          Finance checks each M-PESA code against the Paybill statement
          {checking ? `, usually by ${formatDateTime(checking.checkBy)}` : null}. You&apos;ll get an
          email when it&apos;s confirmed.
        </Alert>
      );
    case 'Expired':
      return (
        <Alert tone="warning" title="This invoice has expired">
          If you paid before {formatDateTime(o.dueAt)}, report the payment below. Otherwise{' '}
          {isStoreOrder(o) ? (
            <TextLink href="/exams">add the papers to your cart again</TextLink>
          ) : (
            <TextLink href="/plans">choose the plan again</TextLink>
          )}{' '}
          for a new invoice.
        </Alert>
      );
    case 'Cancelled':
      return (
        <Alert tone="info" title={`Cancelled on ${formatDateTime(o.closedAt ?? o.issuedAt)}`} />
      );
    default:
      return rejected && Number(o.amountPaid) === 0 ? (
        <Alert tone="warning" title={`Your payment ${rejected.code} wasn't accepted`}>
          {rejected.rejectionReason} Check the code on your M-PESA message and report it again.
        </Alert>
      ) : Number(o.amountPaid) > 0 ? (
        <Alert tone="info" title={`${formatKes(o.amountPaid)} received`}>
          {formatKes(o.balance)} is still to pay by {formatDateTime(o.dueAt)}.
        </Alert>
      ) : null;
  }
}

/** The Paybill steps, with the invoice number as the account. */
function HowToPay({ order: o }: { order: OrderView }) {
  const pay = o.pay!;
  const steps = [
    <>Open M-PESA on your phone and choose Lipa na M-PESA, then Pay Bill.</>,
    <>
      Business number: <strong className="font-mono">{pay.paybillNumber}</strong>
    </>,
    <>
      Account number: <strong className="font-mono">{pay.account}</strong>
    </>,
    <>
      Amount: <strong className="tabular-nums">{formatKes(pay.amount)}</strong>
    </>,
    <>Enter your M-PESA PIN and send. Keep the confirmation message.</>,
  ];
  return (
    <Card>
      <CardHeader
        title="How to pay"
        description={`Pay by ${formatDateTime(o.dueAt)}. The invoice closes after that.`}
      />
      <CardBody>
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          {steps.map((step, i) => (
            <li key={i} className="text-body text-ink">
              {step}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

/** "I've paid": the M-PESA code, amount, phone and time, and optionally a screenshot. */
function ReportPayment({ order: o, onReported }: { order: OrderView; onReported: () => void }) {
  const api = useApi();
  const first = o.status === 'AwaitingPayment';
  const [open, setOpen] = useState(first);
  const [code, setCode] = useState('');
  const [amount, setAmount] = useState(String(Number(o.balance)));
  const [phone, setPhone] = useState('');
  const [paidAt, setPaidAt] = useState(nowInNairobi);
  const [proof, setProof] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  if (!open)
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {o.status === 'Expired' ? 'I paid before it expired' : 'Report another payment'}
        </Button>
      </div>
    );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const missing: FieldErrors = {};
    if (!code.trim()) missing.code = ['Enter the M-PESA code from your confirmation message.'];
    if (!phone.trim()) missing.phone = ['Enter the phone number you paid from.'];
    if (!paidAt) missing.paidAt = ['Enter when you paid.'];
    if (Object.keys(missing).length > 0) return setErrors(missing);

    setBusy(true);
    setErrors({});
    try {
      await api.fetch.POST('/api/v1/me/orders/{id}/payments', {
        params: { path: { id: o.id } },
        body: {} as never,
        bodySerializer: () => {
          const form = new FormData();
          form.append('code', normaliseCode(code));
          form.append('amount', amount);
          form.append('phone', phone.trim());
          form.append('paidAt', `${paidAt}:00+03:00`);
          if (proof) form.append('proof', proof);
          return form;
        },
      });
      toast.success("Payment reported. We'll email you once finance has checked it.");
      setCode('');
      setProof(null);
      setOpen(false);
      onReported();
    } catch (e) {
      if (isApiError(e) && Object.keys(e.fieldErrors).length > 0) setErrors(e.fieldErrors);
      else if (isApiError(e)) setErrors({ code: [e.message] });
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="I've paid"
        description="Tell us the payment from your M-PESA message so finance can match it."
      />
      <CardBody>
        <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="M-PESA code"
              required
              hint="10 letters and numbers, e.g. SKL4ABCD12."
              error={errors.code?.[0]}
            >
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={14}
                className="font-mono uppercase"
              />
            </Field>
            <Field label="Amount paid (KES)" required error={errors.amount?.[0]}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field
              label="Phone number you paid from"
              required
              hint="e.g. 0712 345 678"
              error={errors.phone?.[0]}
            >
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
            <Field label="When you paid" required hint="Kenya time." error={errors.paidAt?.[0]}>
              <Input
                type="datetime-local"
                value={paidAt}
                max={nowInNairobi()}
                onChange={(e) => setPaidAt(e.target.value)}
              />
            </Field>
          </div>
          <Field
            label="Screenshot of the M-PESA message"
            hint="Optional. PDF, PNG or JPEG, up to 5 MB. Only finance sees it."
            error={errors.proof?.[0]}
          >
            <FileUpload
              accept={PROOF_TYPES}
              maxBytes={PROOF_MAX}
              value={proof}
              onValueChange={setProof}
              onReject={(message) => setErrors({ proof: [message] })}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={busy}>
              Report payment
            </Button>
            {!first ? (
              <Button variant="neutral" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      </CardBody>
    </Card>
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

function Summary({ order: o, meId }: { order: OrderView; meId: string | undefined }) {
  return (
    <Card>
      <CardHeader title="Order" />
      <CardBody className="flex flex-col gap-4">
        <dl className="grid gap-4 sm:grid-cols-[11rem_1fr]">
          <Row label="Status">
            <StatusPill tone={ORDER_STATUS[o.status].tone}>
              {ORDER_STATUS[o.status].label}
            </StatusPill>
          </Row>
          {o.forUserId !== meId ? <Row label="For">{o.forName}</Row> : null}
          {o.payerId !== meId ? <Row label="Paid by">{o.payerName}</Row> : null}
          <Row label="Issued">{formatDateTime(o.issuedAt)}</Row>
          {Number(o.amountRefunded) > 0 ? (
            <Row label="Refunded">{formatKes(o.amountRefunded)}</Row>
          ) : null}
        </dl>
        <ul className="divide-line flex flex-col divide-y" aria-label="Items">
          {o.items.map((i) => (
            <li key={i.code} className="flex flex-wrap justify-between gap-3 py-2">
              <span>
                <span className="font-semibold">{i.description}</span>
                {i.duration ? (
                  <span className="text-ink-2"> · {durationLabel(i.duration)}</span>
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
  );
}

function ReportedPayments({
  payments,
  loading,
  error,
  onRetry,
}: {
  payments: readonly PaymentView[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  if (loading) return <Skeleton className="h-16 w-full" />;
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (!payments || payments.length === 0) return null;
  return (
    <Card>
      <CardHeader title="Payments you reported" />
      <CardBody>
        <ul className="divide-line flex flex-col divide-y">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold">{p.code}</span>
                <StatusPill tone={PAYMENT[p.status].tone}>{PAYMENT[p.status].label}</StatusPill>
              </div>
              <span className="text-body-s text-ink-2">
                {formatKes(
                  p.status === 'Confirmed' && p.confirmedAmount != null
                    ? p.confirmedAmount
                    : p.amount
                )}{' '}
                from {p.phone}, paid {formatDateTime(p.paidAt)}
              </span>
              {p.rejectionReason ? (
                <span className="text-body-s text-ink-2">Why: {p.rejectionReason}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
