'use client';

import NextLink from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { isApiError } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { actionName, areaName, recordName, type AuditEntry } from './audit';
import { AboutRecord, Actor, Changes } from './audit-parts';

const ANY = 'any';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const columns: readonly Column<AuditEntry>[] = [
  {
    key: 'when',
    header: 'When',
    cell: (e) => <span className="whitespace-nowrap">{formatDateTime(e.occurredAt)}</span>,
  },
  {
    key: 'action',
    header: 'What was done',
    cell: (e) => (
      <NextLink
        href={`/staff/audit/${e.id}`}
        className="text-crimson font-semibold hover:underline"
      >
        {actionName(e.action)}
      </NextLink>
    ),
  },
  { key: 'record', header: 'To what', cell: (e) => <AboutRecord entry={e} /> },
  { key: 'actor', header: 'By whom', cell: (e) => <Actor entry={e} /> },
];

const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);

/**
 * Staff Console → Audit trail. The filters live in the address, so a search can be bookmarked and other pages can
 * open one: ?actor= for everything one person did, ?type= and ?record= for everything done to one record.
 */
export function AuditLog() {
  const api = useApi();
  const router = useRouter();
  const search = useSearchParams();
  const value = (key: string) => search.get(key) || undefined;
  const actor = value('actor');
  const actorId = actor && UUID.test(actor) ? actor : undefined;
  const area = value('area');
  const action = value('action');
  const type = value('type');
  const record = value('record');
  const from = value('from');
  const to = value('to');
  const page = Math.max(1, Math.floor(Number(value('page'))) || 1);

  function set(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(search.toString());
    // Any change of filter starts again from the first page.
    for (const [key, v] of Object.entries({ page: undefined, ...changes })) {
      if (v) next.set(key, v);
      else next.delete(key);
    }
    const query = next.toString();
    router.replace(query ? `/staff/audit?${query}` : '/staff/audit', { scroll: false });
  }

  const options = api.query.useQuery('get', '/api/v1/admin/audit-logs/filters');
  const entries = api.query.useQuery('get', '/api/v1/admin/audit-logs', {
    params: {
      query: {
        actorId,
        area,
        action,
        targetType: type,
        targetId: record,
        from,
        to,
        page,
        size: 25,
      },
    },
  });
  const rows = entries.data?.data;
  const pagination = entries.data?.meta.pagination;
  const refusal =
    isApiError(entries.error) && entries.error.isValidation ? entries.error.fieldErrors : null;
  const filtered = [...search.keys()].some((k) => k !== 'page');

  return (
    <>
      <PageHeader
        title="Audit trail"
        description={
          actorId
            ? `Everything ${rows?.[0]?.actorName ?? 'one person'} did that is recorded, newest first.`
            : record
              ? `Everything recorded about ${rows?.[0]?.targetName ?? 'one record'}, newest first.`
              : 'Who did what, and when, newest first. Nothing here can be changed or removed.'
        }
      />
      <div className="mb-6 flex flex-wrap items-end gap-4">
        <Field label="Area" className="w-full sm:w-52">
          <Select
            value={area ?? ANY}
            onValueChange={(v) => set({ area: v === ANY ? undefined : v, action: undefined })}
            options={[
              { value: ANY, label: 'Everything' },
              ...(options.data?.areas ?? [])
                .map((a) => ({ value: a, label: areaName(a) }))
                .sort(byLabel),
            ]}
          />
        </Field>
        <Field label="What was done" className="w-full sm:w-72">
          <Select
            value={action ?? ANY}
            onValueChange={(v) => set({ action: v === ANY ? undefined : v })}
            options={[
              { value: ANY, label: 'Anything' },
              ...(options.data?.actions ?? [])
                .filter((a) => !area || a.startsWith(`${area}.`))
                .map((a) => ({ value: a, label: actionName(a) }))
                .sort(byLabel),
            ]}
          />
        </Field>
        <Field label="Kind of record" className="w-full sm:w-52">
          <Select
            value={type ?? ANY}
            onValueChange={(v) => set({ type: v === ANY ? undefined : v, record: undefined })}
            options={[
              { value: ANY, label: 'Any' },
              ...(options.data?.targetTypes ?? [])
                .map((t) => ({ value: t, label: recordName(t) }))
                .sort(byLabel),
            ]}
          />
        </Field>
        <Field label="From" className="w-44">
          <Input
            type="date"
            value={from ?? ''}
            onChange={(e) => set({ from: e.target.value || undefined })}
          />
        </Field>
        <Field label="To" className="w-44" error={refusal?.to?.[0]}>
          <Input
            type="date"
            value={to ?? ''}
            onChange={(e) => set({ to: e.target.value || undefined })}
          />
        </Field>
        {filtered ? (
          <Button variant="tertiary" onClick={() => router.replace('/staff/audit')}>
            Clear filters
          </Button>
        ) : null}
      </div>
      {refusal?.to ? null : (
        <DataTable
          caption="Audit trail"
          columns={columns}
          rows={rows}
          rowKey={(e) => e.id}
          loading={entries.isPending}
          error={entries.isError ? entries.error : undefined}
          onRetry={() => void entries.refetch()}
          empty={
            <EmptyState title="Nothing recorded">
              Nothing has been recorded that matches. Try fewer filters or other dates.
            </EmptyState>
          }
          footer={
            pagination ? (
              <Pagination
                page={Number(pagination.page)}
                totalPages={Number(pagination.totalPages)}
                totalItems={Number(pagination.totalItems)}
                onPageChange={(p) => set({ page: String(p) })}
                itemLabel="entries"
              />
            ) : null
          }
        />
      )}
    </>
  );
}

const term = 'text-body-s text-ink-3 font-semibold';
const more = 'text-crimson font-semibold hover:underline';

/** One entry: who, when, from where, and what changed. */
export function AuditEntryPage({ id }: { id: string }) {
  const api = useApi();
  const entry = api.query.useQuery('get', '/api/v1/admin/audit-logs/{id}', {
    params: { path: { id } },
  });
  const e = entry.data?.entry;

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: 'Audit trail', href: '/staff/audit' },
          { label: e ? actionName(e.action) : 'Entry' },
        ]}
      />
      {entry.isPending ? (
        <Skeleton className="h-64 w-full max-w-3xl" />
      ) : entry.isError ? (
        <ErrorState error={entry.error} onRetry={() => void entry.refetch()} />
      ) : e ? (
        <>
          <PageHeader title={actionName(e.action)} description={formatDateTime(e.occurredAt)} />
          <div className="flex max-w-3xl flex-col gap-6">
            <Card>
              <CardHeader title="Who and what" />
              <CardBody>
                <dl className="grid gap-3 sm:grid-cols-[11rem_1fr]">
                  <dt className={term}>By whom</dt>
                  <dd className="min-w-0">
                    <Actor entry={e} />
                    {entry.data.actorEmail ? (
                      <span className="text-body-s text-ink-3 block break-all">
                        {entry.data.actorEmail}
                      </span>
                    ) : null}
                  </dd>
                  <dt className={term}>To what</dt>
                  <dd className="min-w-0">
                    <AboutRecord entry={e} />
                  </dd>
                  {entry.data.ipAddress ? (
                    <>
                      <dt className={term}>Internet address</dt>
                      <dd>{entry.data.ipAddress}</dd>
                    </>
                  ) : null}
                  {entry.data.correlationId ? (
                    <>
                      <dt className={term}>Reference for support</dt>
                      <dd className="font-mono break-all">{entry.data.correlationId}</dd>
                    </>
                  ) : null}
                </dl>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="What was recorded" />
              <CardBody>
                <Changes changes={e.changes} />
              </CardBody>
            </Card>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {e.targetType && e.targetId ? (
                <NextLink
                  className={more}
                  href={`/staff/audit?type=${encodeURIComponent(e.targetType)}&record=${encodeURIComponent(e.targetId)}`}
                >
                  Everything about this record
                </NextLink>
              ) : null}
              {e.actorId ? (
                <NextLink className={more} href={`/staff/audit?actor=${e.actorId}`}>
                  Everything this person did
                </NextLink>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
