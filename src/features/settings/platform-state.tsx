'use client';

import { useQueryClient } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { fromNairobiInput, toNairobiInput } from '@/features/classes/classes';
import { serverErrors } from '@/features/people/details-forms';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime, LOCALE } from '@/lib/format';
import { usePermission } from '@/lib/session/session-provider';
import { LastChanged } from './last-changed';

type Maintenance = components['schemas']['MaintenanceView'];
type FeatureFlag = components['schemas']['FeatureFlagResponse'];
type RetentionRule = components['schemas']['RetentionRuleView'];

const MAINTENANCE = '/api/v1/admin/maintenance';
const FLAGS = '/api/v1/admin/feature-flags';
const RETENTION = '/api/v1/admin/retention';

// ---------------------------------------------------------------- maintenance

/** Staff Console → Maintenance: close the platform to everyone else, change what they read, and open it again. */
export function MaintenancePage() {
  const api = useApi();
  const maintenance = api.query.useQuery('get', MAINTENANCE);
  return (
    <>
      <PageHeader
        title="Maintenance"
        description="While Phronesis is closed, only people who run the maintenance can use it. Everyone else sees your message."
      />
      {maintenance.isPending ? (
        <Skeleton className="h-72 w-full max-w-2xl" />
      ) : maintenance.isError ? (
        <ErrorState error={maintenance.error} onRetry={() => void maintenance.refetch()} />
      ) : (
        <MaintenanceForm key={maintenance.data.changedAt} state={maintenance.data} />
      )}
    </>
  );
}

function MaintenanceForm({ state }: { state: Maintenance }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState(state.message ?? '');
  const [end, setEnd] = useState(state.active ? toNairobiInput(state.expectedEnd) : '');
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [asking, setAsking] = useState<'close' | 'open' | null>(null);
  const [busy, setBusy] = useState(false);

  async function set(active: boolean, done: string) {
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(MAINTENANCE, {
        body: {
          active,
          message: active ? message.trim() : null,
          expectedEnd: active ? fromNairobiInput(end) : null,
        },
      });
      setErrors({});
      setFailure(null);
      toast.success(done);
      queryClient.setQueryData(api.query.queryOptions('get', MAINTENANCE).queryKey, data);
      void queryClient.invalidateQueries({ queryKey: ['get', '/api/v1/maintenance'] });
    } catch (e) {
      const { fields, message: other } = serverErrors(e);
      setErrors(fields);
      setFailure(other);
    } finally {
      setBusy(false);
    }
  }

  function ready(): boolean {
    if (message.trim()) return true;
    setErrors({
      message: 'Say what people should be told, e.g. what is happening and when to come back.',
    });
    return false;
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title={state.active ? 'Closed for maintenance' : 'Open'}
        description={
          state.active
            ? 'It stays closed until someone opens it, whatever time you gave.'
            : 'Everyone can use Phronesis.'
        }
        action={
          <StatusPill tone={state.active ? 'warning' : 'success'}>
            {state.active ? 'Closed' : 'Open'}
          </StatusPill>
        }
      />
      <CardBody>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ready()) return;
            if (state.active) void set(true, 'Message changed');
            else setAsking('close');
          }}
        >
          {failure ? <Alert tone="danger">{failure}</Alert> : null}
          <Field
            label="What people are told"
            hint="Say what is happening and when to come back. Up to 300 characters."
            error={errors.message}
            required
          >
            <Textarea
              rows={3}
              maxLength={300}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </Field>
          <Field
            label="Expected to open again"
            optionalText="optional"
            hint="In Nairobi time, within 7 days. Only what people are told."
            error={errors.expectedEnd}
            className="max-w-xs"
          >
            <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            {state.active ? (
              <>
                <Button onClick={() => setAsking('open')} disabled={busy}>
                  Open Phronesis again
                </Button>
                <Button type="submit" variant="secondary" loading={busy}>
                  Change the message
                </Button>
              </>
            ) : (
              <Button type="submit" variant="destructive" disabled={busy}>
                Close for maintenance
              </Button>
            )}
          </div>
          <LastChanged at={state.changedAt} by={state.changedBy} />
        </form>
      </CardBody>
      <ConfirmDialog
        open={asking === 'close'}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Close Phronesis for maintenance?"
        description="Everyone who doesn’t run the maintenance is shut out straight away, including learners in the middle of an assessment and people in a class. Assessment time limits keep running. Emails and other background work carry on."
        confirmLabel="Close it now"
        tone="destructive"
        onConfirm={() => set(true, 'Phronesis is closed for maintenance')}
      />
      <ConfirmDialog
        open={asking === 'open'}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Open Phronesis again?"
        description="Everyone can use it straight away."
        confirmLabel="Open it"
        onConfirm={() => set(false, 'Phronesis is open again')}
      />
    </Card>
  );
}

// ---------------------------------------------------------------- features

/** Staff Console → Features: which modules members can see and use. */
export function FeatureFlags() {
  const api = useApi();
  const queryClient = useQueryClient();
  const flags = api.query.useQuery('get', FLAGS);
  const [asking, setAsking] = useState<FeatureFlag | null>(null);

  async function change(flag: FeatureFlag) {
    try {
      const { data } = await api.fetch.PUT(`${FLAGS}/{key}`, {
        params: { path: { key: flag.key } },
        body: { enabled: !flag.enabled },
      });
      queryClient.setQueryData(
        api.query.queryOptions('get', FLAGS).queryKey,
        (all: FeatureFlag[] | undefined) => all?.map((f) => (data && f.key === data.key ? data : f))
      );
      void queryClient.invalidateQueries({ queryKey: ['get', '/api/v1/features'] });
      toast.success(`${flag.name}: ${flag.enabled ? 'turned off' : 'turned on'}`);
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  return (
    <>
      <PageHeader
        title="Features"
        description="The parts of Phronesis people can use. Turn one on only when it has been checked and is ready for everyone."
      />
      {flags.isPending ? (
        <Skeleton className="h-96 w-full max-w-3xl" />
      ) : flags.isError ? (
        <ErrorState error={flags.error} onRetry={() => void flags.refetch()} />
      ) : (
        <Card className="max-w-3xl">
          <CardBody className="divide-line flex flex-col divide-y py-0">
            {flags.data.map((f) => (
              <div key={f.key} className="py-2">
                <Switch
                  label={f.name}
                  description={f.enabled ? 'On for everyone' : 'Off: nobody sees it'}
                  checked={f.enabled}
                  onCheckedChange={() => setAsking(f)}
                />
                <LastChanged at={f.changedAt} by={f.changedBy} />
              </div>
            ))}
          </CardBody>
        </Card>
      )}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={asking ? `Turn ${asking.enabled ? 'off' : 'on'} “${asking.name}”?` : ''}
        description={
          asking?.enabled
            ? 'Its pages disappear for everyone straight away. Nothing is deleted, and everything is there again when you turn it back on.'
            : 'Its pages appear straight away for everyone who may use them.'
        }
        confirmLabel={asking?.enabled ? 'Turn it off' : 'Turn it on'}
        tone={asking?.enabled ? 'destructive' : 'default'}
        onConfirm={async () => {
          if (asking) await change(asking);
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------- keeping records

const count = new Intl.NumberFormat(LOCALE);

/** Staff Console → Keeping records: how long old working records are kept, and the nightly clean-up. */
export function RetentionPage() {
  const api = useApi();
  const queryClient = useQueryClient();
  const maySet = usePermission('admin.settings');
  const retention = api.query.useQuery('get', RETENTION);
  const [asking, setAsking] = useState(false);
  const r = retention.data;

  async function change(enabled: boolean) {
    try {
      const { data } = await api.fetch.PUT(RETENTION, { body: { enabled } });
      queryClient.setQueryData(api.query.queryOptions('get', RETENTION).queryKey, data);
      toast.success(enabled ? 'The nightly clean-up is on' : 'The nightly clean-up is off');
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  const columns: readonly Column<RetentionRule>[] = [
    {
      key: 'name',
      header: 'Records',
      cell: (rule) => (
        <div className="flex flex-col">
          <span className="font-semibold">{rule.name}</span>
          <span className="text-body-s text-ink-3">{rule.description}</span>
        </div>
      ),
    },
    {
      key: 'kept',
      header: 'Kept for',
      cell: (rule) => (
        <span className="whitespace-nowrap">{count.format(Number(rule.days))} days</span>
      ),
    },
    {
      key: 'old',
      header: 'Old enough to remove',
      cell: (rule) => (
        <div className="flex flex-col">
          <span className="tabular-nums">{count.format(Number(rule.oldEnough))}</span>
          <span className="text-body-s text-ink-3">
            from before {formatDate(rule.removesBefore)}
          </span>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Keeping records"
        description="A nightly clean-up can remove old working records. The audit trail, payments, people, learning records and content are never removed by it."
      />
      {retention.isPending ? (
        <Skeleton className="h-96 w-full max-w-4xl" />
      ) : retention.isError ? (
        <ErrorState error={retention.error} onRetry={() => void retention.refetch()} />
      ) : r ? (
        <div className="flex max-w-4xl flex-col gap-6">
          <Card>
            <CardHeader
              title="Nightly clean-up"
              action={
                <StatusPill tone={r.enabled ? 'success' : 'neutral'}>
                  {r.enabled ? 'On' : 'Off'}
                </StatusPill>
              }
            />
            <CardBody className="flex flex-col items-start gap-3">
              <p className="text-body text-ink">
                {r.nextRunAt
                  ? `Next runs ${formatDateTime(r.nextRunAt)}.`
                  : 'It is off, so nothing is removed.'}
              </p>
              {r.lastRun ? (
                <p className="text-body-s text-ink-2">
                  Last ran {formatDateTime(r.lastRun.at)} and removed{' '}
                  {count.format(
                    Object.values(r.lastRun.removed).reduce<number>((sum, n) => sum + Number(n), 0)
                  )}{' '}
                  records.
                </p>
              ) : (
                <p className="text-body-s text-ink-2">It has never run.</p>
              )}
              <LastChanged at={r.changedAt} by={r.changedBy} />
              <Button
                variant={r.enabled ? 'secondary' : 'destructive'}
                onClick={() => setAsking(true)}
              >
                {r.enabled ? 'Turn the clean-up off' : 'Turn the clean-up on'}
              </Button>
            </CardBody>
          </Card>
          <DataTable
            caption="How long records are kept"
            columns={columns}
            rows={r.rules}
            rowKey={(rule) => rule.key}
          />
          {maySet ? (
            <p>
              <NextLink
                href="/staff/settings"
                className="text-crimson font-semibold hover:underline"
              >
                Change how long they are kept
              </NextLink>
            </p>
          ) : null}
        </div>
      ) : null}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={r?.enabled ? 'Turn the nightly clean-up off?' : 'Turn the nightly clean-up on?'}
        description={
          r?.enabled
            ? 'Old records are kept until someone turns it on again.'
            : 'It first runs at the next 2 am, and then every night. What it removes can’t be brought back, so make sure the periods below have been checked first.'
        }
        confirmLabel={r?.enabled ? 'Turn it off' : 'Turn it on'}
        tone={r?.enabled ? 'default' : 'destructive'}
        onConfirm={() => change(!r?.enabled)}
      />
    </>
  );
}
