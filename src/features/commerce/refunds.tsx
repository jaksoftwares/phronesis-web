'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { fromLocalInput, toLocalInput } from '@/features/assessments/assessments';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime, formatKes } from '@/lib/format';
import { usePermission, useSession } from '@/lib/session/session-provider';

type OrderView = components['schemas']['OrderView'];

/** Refunds made on M-PESA for the order, and recording a new one. */
export function RefundsCard({ order, onRecorded }: { order: OrderView; onRecorded: () => void }) {
  const api = useApi();
  const { session } = useSession();
  const canRecord = usePermission('refunds.record');
  const mine = session?.user.id === order.payerId || session?.user.id === order.forUserId;
  const refundable = Number(order.amountPaid) - Number(order.amountRefunded);
  const refunds = api.query.useQuery('get', '/api/v1/admin/orders/{id}/refunds', {
    params: { path: { id: order.id } },
  });

  if (refundable <= 0 && refunds.data?.length === 0) return null;

  return (
    <Card>
      <CardHeader
        title="Refunds"
        description="Refunds are sent on M-PESA and recorded here with their M-PESA code, so the statement reconciles. The payer is emailed."
        action={
          canRecord && !mine && refundable > 0 ? (
            <RecordRefundButton
              order={order}
              refundable={refundable}
              onDone={() => {
                void refunds.refetch();
                onRecorded();
              }}
            />
          ) : undefined
        }
      />
      <CardBody>
        {refunds.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : refunds.isError ? (
          <ErrorState error={refunds.error} onRetry={() => void refunds.refetch()} />
        ) : refunds.data.length === 0 ? (
          <p className="text-body-s text-ink-2">No refunds.</p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {refunds.data.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 py-3">
                <span className="text-body text-ink">
                  <span className="font-semibold tabular-nums">{formatKes(r.amount)}</span>
                  {' · '}
                  <span className="font-mono">{r.code}</span>
                  {' · '}
                  {formatDateTime(r.refundedAt)}
                </span>
                <span className="text-body-s text-ink-2">{r.reason}</span>
                {r.endedAccess ? (
                  <span className="text-body-s text-ink-2">What the order bought was ended.</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function RecordRefundButton({
  order,
  refundable,
  onDone,
}: {
  order: OrderView;
  refundable: number;
  onDone: () => void;
}) {
  const api = useApi();
  const boughtAPlan = order.items.some((i) => i.type === 'Plan');
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [code, setCode] = useState('');
  const [refundedAt, setRefundedAt] = useState('');
  const [reason, setReason] = useState('');
  const [endAccess, setEndAccess] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  function start() {
    setAmount(String(refundable));
    setCode('');
    setRefundedAt(toLocalInput(new Date().toISOString()));
    setReason('');
    setEndAccess(false);
    setErrors({});
    setOpen(true);
  }

  async function record() {
    setBusy(true);
    setErrors({});
    try {
      await api.fetch.POST('/api/v1/admin/orders/{id}/refunds', {
        params: { path: { id: order.id } },
        body: {
          amount: Number(amount),
          code: code.trim(),
          refundedAt: fromLocalInput(refundedAt) ?? '',
          reason: reason.trim(),
          endAccess,
        },
      });
      toast.success(`Refund of ${formatKes(Number(amount))} recorded`);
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
      <Button variant="neutral" onClick={start}>
        Record a refund
      </Button>
      <DialogContent
        title={`Record a refund for ${order.reference}`}
        description={`Send the money on M-PESA first, then record it here. Up to ${formatKes(refundable)} can be refunded.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void record()}>
              Record refund
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-4">
            <Field label="Amount (KES)" required error={errors.amount?.[0]} className="w-40">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="M-PESA code" required error={errors.code?.[0]} className="w-48">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoCapitalize="characters"
                maxLength={12}
              />
            </Field>
          </div>
          <Field
            label="Sent"
            required
            hint="Your local time, from the M-PESA message."
            error={errors.refundedAt?.[0]}
          >
            <Input
              type="datetime-local"
              value={refundedAt}
              onChange={(e) => setRefundedAt(e.target.value)}
            />
          </Field>
          <Field label="Reason" required hint="Emailed to the payer." error={errors.reason?.[0]}>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
            />
          </Field>
          {boughtAPlan ? (
            <Checkbox
              label="Also end what this order bought: cancel its plan and stop its access now"
              checked={endAccess}
              onCheckedChange={(c) => setEndAccess(c === true)}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
