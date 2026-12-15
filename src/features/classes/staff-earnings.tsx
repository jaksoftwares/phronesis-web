'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime, formatKes } from '@/lib/format';
import { nairobiDay } from './classes';
import { EARNING_COLUMNS, Figure, PAYOUT_COLUMNS } from './teacher-earnings';

type Rates = components['schemas']['EarningsRatesView'];
type Balance = components['schemas']['TeacherBalanceView'];

const EARNINGS = '/api/v1/admin/earnings';

/** "2026-12-15" as a date to show. */
const day = (d: string) => formatDate(`${d}T12:00:00+03:00`);

/** Staff Console → Teacher earnings: the rate card and what each teacher is owed. */
export function StaffEarnings() {
  const api = useApi();
  const balances = api.query.useQuery('get', `${EARNINGS}/teachers`);

  const columns: readonly Column<Balance>[] = [
    {
      key: 'teacher',
      header: 'Teacher',
      cell: (b) => (
        <TextLink href={`/staff/earnings/${b.teacher.userId}`} className="font-semibold">
          {b.teacher.name}
        </TextLink>
      ),
    },
    {
      key: 'owed',
      header: 'Owed',
      align: 'end',
      cell: (b) => (
        <span className="font-semibold">
          {formatKes(b.owed)}{' '}
          <span className="text-ink-3 font-normal">({Number(b.owedLines)} lines)</span>
        </span>
      ),
    },
    {
      key: 'pending',
      header: 'Waiting for rates',
      align: 'end',
      cell: (b) => String(Number(b.pending)),
    },
    { key: 'paid', header: 'Paid so far', align: 'end', cell: (b) => formatKes(b.paidTotal) },
    { key: 'last', header: 'Last paid', cell: (b) => (b.lastPaidOn ? day(b.lastPaidOn) : 'Never') },
  ];

  return (
    <>
      <PageHeader
        title="Teacher earnings"
        description="What teachers earn per class (D-035), and what each is owed. Pay teachers outside the platform, then record the payout here."
      />
      <div className="flex max-w-5xl flex-col gap-6">
        <RateCard />
        <DataTable
          caption="Teachers with earnings, most owed first"
          columns={columns}
          rows={balances.data}
          rowKey={(b) => b.teacher.userId}
          loading={balances.isPending}
          error={balances.error}
          onRetry={() => void balances.refetch()}
          empty="No teacher has earned yet."
        />
      </div>
    </>
  );
}

function RateCard() {
  const api = useApi();
  const queryClient = useQueryClient();
  const rates = api.query.useQuery('get', `${EARNINGS}/rates`);
  const [editing, setEditing] = useState(false);

  if (rates.isPending) return <Skeleton className="h-48 w-full" />;
  if (rates.isError) return <ErrorState error={rates.error} onRetry={() => void rates.refetch()} />;
  const current = rates.data.current;
  const earlier = rates.data.history.filter((r) => r.id !== current?.id);

  return (
    <Card>
      <CardHeader
        title="Rate card"
        description="Applies to classes from the moment it is set. Classes already priced keep their rates."
        action={
          <Button variant="neutral" size="sm" onClick={() => setEditing(true)}>
            {current ? 'Change rates' : 'Set rates'}
          </Button>
        }
      />
      <CardBody className="flex flex-col gap-4">
        {current ? (
          <>
            <RateFigures rates={current} />
            <p className="text-body-s text-ink-3">
              Set by {current.setBy.name}, {formatDateTime(current.effectiveFrom)}
            </p>
          </>
        ) : (
          <Alert tone="warning">
            No rates yet. Classes taught wait to be priced until you set them.
          </Alert>
        )}
        {earlier.length > 0 ? (
          <details>
            <summary className="text-body-s text-ink-2 cursor-pointer">
              Earlier rate cards ({earlier.length})
            </summary>
            <ul className="text-body-s text-ink-2 mt-2 flex flex-col gap-1">
              {earlier.map((r) => (
                <li key={r.id}>
                  From {formatDateTime(r.effectiveFrom)}: one-to-one {formatKes(r.oneToOnePerHour)}
                  /h · group {formatKes(r.groupPerHour)}/h + {formatKes(r.groupPerLearnerHour)} per
                  learner/h · fee {Number(r.platformFeePercent)}%
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </CardBody>
      {editing ? (
        <RatesDialog
          current={current}
          onClose={() => setEditing(false)}
          onSaved={(data) =>
            queryClient.setQueryData(
              api.query.queryOptions('get', `${EARNINGS}/rates`).queryKey,
              data
            )
          }
        />
      ) : null}
    </Card>
  );
}

function RateFigures({ rates: r }: { rates: Rates }) {
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      <Figure label="One-to-one, per hour" value={formatKes(r.oneToOnePerHour)} />
      <Figure label="Group, per hour" value={formatKes(r.groupPerHour)} />
      <Figure label="Group, per learner per hour" value={formatKes(r.groupPerLearnerHour)} />
      <Figure label="Platform fee" value={`${Number(r.platformFeePercent)}%`} />
    </div>
  );
}

function RatesDialog({
  current,
  onClose,
  onSaved,
}: {
  current: Rates | null;
  onClose: () => void;
  onSaved: (data: components['schemas']['EarningsRatesHistory']) => void;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [one, setOne] = useState(current ? String(Number(current.oneToOnePerHour)) : '');
  const [group, setGroup] = useState(current ? String(Number(current.groupPerHour)) : '');
  const [perLearner, setPerLearner] = useState(
    current ? String(Number(current.groupPerLearnerHour)) : ''
  );
  const [fee, setFee] = useState(current ? String(Number(current.platformFeePercent)) : '');
  const [busy, setBusy] = useState(false);
  const filled = [one, group, perLearner, fee].every(
    (v) => v.trim() !== '' && Number.isFinite(Number(v))
  );

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(`${EARNINGS}/rates`, {
        body: {
          oneToOnePerHour: Number(one),
          groupPerHour: Number(group),
          groupPerLearnerHour: Number(perLearner),
          platformFeePercent: Number(fee),
        },
      });
      if (data) onSaved(data);
      await queryClient.invalidateQueries({ queryKey: ['get', `${EARNINGS}/teachers`] });
      toast.success('Rates set. Classes waiting for rates are priced now.');
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const amount = (label: string, value: string, set: (v: string) => void, hint?: string) => (
    <Field label={label} required hint={hint}>
      <Input
        type="number"
        min={0}
        step="0.01"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </Field>
  );

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        title={current ? 'Change rates' : 'Set rates'}
        description="Amounts in KES. A class's gross is its rate for the hours taught; the platform fee comes off that."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} disabled={!filled} onClick={() => void save()}>
              Set rates
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {amount('One-to-one, per hour', one, setOne, 'Earned whenever the credit is used.')}
          {amount('Group, per hour', group, setGroup, 'Base for each group session held.')}
          {amount(
            'Group, per learner per hour',
            perLearner,
            setPerLearner,
            'For each learner who attends.'
          )}
          <Field label="Platform fee (%)" required hint="0 to 100.">
            <Input
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Staff Console → one teacher's earnings, and recording a payout. */
export function StaffTeacherEarnings({ teacherUserId }: { teacherUserId: string }) {
  const api = useApi();
  const summary = api.query.useQuery('get', `${EARNINGS}/teachers/{teacherUserId}`, {
    params: { path: { teacherUserId } },
  });
  const [paying, setPaying] = useState(false);

  if (summary.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (summary.isError)
    return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />;
  const s = summary.data;

  return (
    <>
      <PageHeader
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: 'Teacher earnings', href: '/staff/earnings' },
              { label: s.teacher.name },
            ]}
          />
        }
        title={s.teacher.name}
        actions={
          Number(s.owed) > 0 ? (
            <Button onClick={() => setPaying(true)}>Record a payout</Button>
          ) : null
        }
      />
      <div className="flex max-w-5xl flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Figure label="Owed" value={formatKes(s.owed)} />
          <Figure label="Paid so far" value={formatKes(s.paidTotal)} />
          <Figure label="Waiting for rates" value={String(Number(s.pending))} />
        </div>
        <DataTable
          caption="Classes and adjustments"
          columns={EARNING_COLUMNS}
          rows={s.lines}
          rowKey={(l) => l.id}
          empty="No earnings yet."
        />
        <Card>
          <CardHeader title="Payouts" />
          <CardBody>
            <DataTable
              caption="Payouts"
              captionHidden
              columns={[
                ...PAYOUT_COLUMNS,
                {
                  key: 'by',
                  header: 'Recorded by',
                  cell: (p) => `${p.recordedBy.name}, ${formatDateTime(p.recordedAt)}`,
                },
              ]}
              rows={s.payouts}
              rowKey={(p) => p.id}
              empty="No payouts yet."
            />
          </CardBody>
        </Card>
      </div>
      {paying ? (
        <PayoutDialog
          teacherUserId={teacherUserId}
          name={s.teacher.name}
          onClose={() => setPaying(false)}
        />
      ) : null}
    </>
  );
}

function PayoutDialog({
  teacherUserId,
  name,
  onClose,
}: {
  teacherUserId: string;
  name: string;
  onClose: () => void;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [through, setThrough] = useState<Date | null>(new Date());
  const [paidOn, setPaidOn] = useState<Date | null>(new Date());
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function record() {
    if (!through || !paidOn) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${EARNINGS}/teachers/{teacherUserId}/payouts`, {
        params: { path: { teacherUserId } },
        body: {
          through: nairobiDay(through),
          paidOn: nairobiDay(paidOn),
          reference: reference.trim(),
          note: note.trim() || null,
        },
      });
      if (data)
        queryClient.setQueryData(
          api.query.queryOptions('get', `${EARNINGS}/teachers/{teacherUserId}`, {
            params: { path: { teacherUserId } },
          }).queryKey,
          data
        );
      await queryClient.invalidateQueries({ queryKey: ['get', `${EARNINGS}/teachers`] });
      toast.success(`Payout recorded. ${name} has been told by email.`);
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        title={`Record a payout to ${name}`}
        description="Record money already sent (e.g. by M-PESA or bank). It settles every owed class up to the date you choose, for exactly their total."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              loading={busy}
              disabled={!through || !paidOn || !reference.trim()}
              onClick={() => void record()}
            >
              Record payout
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Covers classes up to" required>
            <DatePicker
              value={through}
              onValueChange={setThrough}
              disabled={{ after: new Date() }}
            />
          </Field>
          <Field label="Paid on" required>
            <DatePicker value={paidOn} onValueChange={setPaidOn} disabled={{ after: new Date() }} />
          </Field>
          <Field label="Payment reference" required hint="e.g. the M-PESA code or bank reference.">
            <Input
              value={reference}
              maxLength={50}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
          <Field label="Note" optionalText="optional">
            <Textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
