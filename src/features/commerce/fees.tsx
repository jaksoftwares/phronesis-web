'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatKes } from '@/lib/format';

type FeeView = components['schemas']['FeeView'];

const ABOUT: Record<FeeView['kind'], string> = {
  TeacherOnboarding:
    'Paid once by an approved teacher. When you confirm the payment, the teacher can start teaching.',
};

/** Staff Console → Plans: one-off fees and their prices. A fee without a price can't be paid yet. */
export function FeesCard() {
  const api = useApi();
  const fees = api.query.useQuery('get', '/api/v1/admin/fees');

  return (
    <Card className="mt-8">
      <CardHeader
        title="One-off fees"
        description="A new price applies to invoices issued from now on. Invoices already issued keep their price."
      />
      <CardBody>
        {fees.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : fees.isError ? (
          <ErrorState error={fees.error} onRetry={() => void fees.refetch()} />
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {fees.data.map((f) => (
              <li key={f.kind} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-body text-ink font-semibold">{f.name}</span>
                  <span className="text-body-s text-ink-2">{ABOUT[f.kind]}</span>
                  <span className="text-body-s text-ink-2">
                    {f.price != null
                      ? `${formatKes(f.price)}${f.changedAt ? `, set ${formatDate(f.changedAt)}` : ''}`
                      : 'No price yet, so teachers can’t pay it.'}
                  </span>
                </div>
                <PriceButton fee={f} onDone={() => void fees.refetch()} />
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function PriceButton({ fee, onDone }: { fee: FeeView; onDone: () => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.fetch.PUT('/api/v1/admin/fees/{kind}', {
        params: { path: { kind: fee.kind } },
        body: { price: Number(price) },
      });
      toast.success(`${fee.name} set to ${formatKes(Number(price))}`);
      setOpen(false);
      onDone();
    } catch (e) {
      setError(isApiError(e) ? (e.fieldErrors.price?.[0] ?? e.message) : userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        if (next) {
          setPrice(fee.price != null ? String(Number(fee.price)) : '');
          setError(null);
        }
      }}
    >
      <Button
        variant="neutral"
        size="sm"
        onClick={() => {
          setPrice(fee.price != null ? String(Number(fee.price)) : '');
          setError(null);
          setOpen(true);
        }}
      >
        {fee.price != null ? 'Change price' : 'Set price'}
      </Button>
      <DialogContent
        size="sm"
        title={fee.name}
        description="Invoices already issued keep their price."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void save()}>
              Save price
            </Button>
          </>
        }
      >
        <Field label="Price (KES)" required hint="Whole shillings." error={error} className="w-40">
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
