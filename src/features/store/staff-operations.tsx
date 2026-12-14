'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import {
  Alert,
  Badge,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { ORDER_STATUS, save } from '@/features/commerce/orders';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime, formatKes } from '@/lib/format';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';
import { SCHEME_STATUS } from './purchases';

type OrderView = components['schemas']['OrderView'];
type OrderStatus = components['schemas']['OrderStatus'];
type DownloadView = components['schemas']['StoreDownloadView'];
type Concern = components['schemas']['StoreDownloadConcern'];
type SchemeRequest = components['schemas']['MarkingSchemeRequestView'];
type SchemeStatus = components['schemas']['MarkingSchemeRequestStatus'];
type Report = components['schemas']['StoreReport'];
type Grouping = components['schemas']['StoreReportGrouping'];
type GroupSales = components['schemas']['StoreGroupSales'];

const ANY = 'any';
const SIZE = 20;

/** Kenya's date today, as a date input value. */
function today(): string {
  return new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
}

function startOfMonth(): string {
  return `${today().slice(0, 8)}01`;
}

// ---------------------------------------------------------------- sales

/** Staff Console → Store → Sales: orders for papers, bundles and marking schemes. */
export function StoreSales() {
  const api = useApi();
  const { session } = useSession();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ANY);
  const [page, setPage] = useState(1);
  const sales = api.query.useQuery('get', '/api/v1/admin/store/sales', {
    params: {
      query: {
        search: search || undefined,
        status: status === ANY ? undefined : (status as OrderStatus),
        page,
        size: SIZE,
      },
    },
  });
  const pagination = sales.data?.meta.pagination;
  const canOpen = can(session, 'orders.view');

  const columns: readonly Column<OrderView>[] = [
    {
      key: 'reference',
      header: 'Invoice',
      cell: (o) =>
        canOpen ? (
          <NextLink
            href={`/staff/orders/${o.id}`}
            className="text-crimson font-mono font-semibold hover:underline"
          >
            {o.reference}
          </NextLink>
        ) : (
          <span className="font-mono">{o.reference}</span>
        ),
    },
    {
      key: 'buyer',
      header: 'Buyer',
      cell: (o) => (
        <div className="flex flex-col">
          <span>{o.payerName}</span>
          {o.forUserId !== o.payerId ? (
            <span className="text-body-s text-ink-3">For {o.forName}</span>
          ) : null}
        </div>
      ),
    },
    { key: 'what', header: 'Bought', cell: (o) => o.items.map((i) => i.description).join(', ') },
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
        title="Store sales"
        description="Orders for papers, bundles and marking schemes. Finance confirms payments and records refunds from Orders."
      />
      <form
        role="search"
        className="mb-5 grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-end"
        onSubmit={(e) => {
          e.preventDefault();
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
        caption="Store sales"
        captionHidden
        columns={columns}
        rows={sales.data?.data}
        rowKey={(o) => o.id}
        loading={sales.isPending}
        error={sales.isError ? sales.error : undefined}
        onRetry={() => void sales.refetch()}
        empty={
          <EmptyState title={filtered ? 'No sale matches' : 'No sales yet'}>
            {filtered
              ? 'Check the reference, e.g. PHX-10001, or search by part of a name or email.'
              : 'Orders appear here when buyers check out.'}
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

// ---------------------------------------------------------------- downloads log

export const CONCERN: Record<Concern, { label: string; tone: Tone; hint: string } | null> = {
  None: null,
  SharedLink: {
    label: 'Opened elsewhere',
    tone: 'warning',
    hint: 'The link was opened from a second address. A third is refused.',
  },
  Burst: {
    label: 'Many in an hour',
    tone: 'danger',
    hint: 'The buyer opened 20 or more papers within an hour.',
  },
};

/** Staff Console → Store → Downloads: every opening of a bought paper, and the ones that look wrong. */
export function StoreDownloads() {
  const api = useApi();
  const [flagged, setFlagged] = useState(false);
  const [page, setPage] = useState(1);
  const log = api.query.useQuery('get', '/api/v1/admin/store/downloads', {
    params: { query: { flagged: flagged || undefined, page, size: SIZE } },
  });
  const pagination = log.data?.meta.pagination;

  const columns: readonly Column<DownloadView>[] = [
    { key: 'at', header: 'When', cell: (d) => formatDateTime(d.at) },
    {
      key: 'who',
      header: 'Buyer',
      cell: (d) => (
        <div className="flex flex-col">
          <span>{d.name}</span>
          <span className="text-body-s text-ink-3">{d.email}</span>
        </div>
      ),
    },
    {
      key: 'paper',
      header: 'Paper',
      cell: (d) => (
        <div className="flex flex-col">
          <span>{d.paperTitle}</span>
          <span className="text-body-s text-ink-3 font-mono">
            {d.paperReference} · v{Number(d.version)}
            {d.orderReference ? ` · ${d.orderReference}` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'mode',
      header: 'Opened',
      cell: (d) => (d.mode === 'Download' ? 'Downloaded' : 'Viewed'),
    },
    {
      key: 'ip',
      header: 'Address',
      cell: (d) => <span className="font-mono">{d.ipAddress ?? '—'}</span>,
    },
    {
      key: 'concern',
      header: 'Concern',
      cell: (d) => {
        const c = CONCERN[d.concern];
        return c ? (
          <Badge tone={c.tone} title={c.hint}>
            {c.label}
          </Badge>
        ) : (
          '—'
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Downloads log"
        description="Every time a bought paper was viewed or downloaded, newest first. Each copy carries the buyer's name and order, so a shared copy leads back to them."
      />
      <div className="mb-5 flex flex-col gap-2">
        <Checkbox
          label="Only openings that look wrong"
          description="A link opened from another address, or many papers opened within an hour."
          checked={flagged}
          onCheckedChange={(on) => {
            setFlagged(on === true);
            setPage(1);
          }}
        />
      </div>
      <DataTable
        caption="Downloads log"
        captionHidden
        columns={columns}
        rows={log.data?.data}
        rowKey={(d) => d.id}
        loading={log.isPending}
        error={log.isError ? log.error : undefined}
        onRetry={() => void log.refetch()}
        empty={
          <EmptyState title={flagged ? 'Nothing looks wrong' : 'No downloads yet'}>
            {flagged
              ? 'No link was opened from several places and no buyer opened papers in bulk.'
              : 'Openings appear here once buyers open their papers.'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="openings"
            />
          ) : null
        }
      />
    </>
  );
}

// ---------------------------------------------------------------- marking-scheme queue

const APPROVAL: Record<string, string> = {
  Bundled: 'Included with the product',
  Role: 'Guardian or verified teacher',
  Reviewed: 'Reviewed by staff',
};

/** Staff Console → Store → Marking schemes: requests to review, approve or decline with a reason. */
export function MarkingSchemeQueue() {
  const api = useApi();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<string>('UnderReview');
  const [page, setPage] = useState(1);
  const [declining, setDeclining] = useState<SchemeRequest | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const queue = api.query.useQuery('get', '/api/v1/admin/store/marking-scheme-requests', {
    params: {
      query: { status: status === ANY ? undefined : (status as SchemeStatus), page, size: SIZE },
    },
  });
  const pagination = queue.data?.meta.pagination;

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: api.query
        .queryOptions('get', '/api/v1/admin/store/marking-scheme-requests')
        .queryKey.slice(0, 2),
    });
  }

  async function approve(r: SchemeRequest) {
    setBusy(r.id);
    try {
      const { data } = await api.fetch.POST(
        '/api/v1/admin/store/marking-scheme-requests/{id}/approve',
        {
          params: { path: { id: r.id } },
        }
      );
      await refresh();
      toast.success(
        data?.status === 'AwaitingPayment'
          ? `Approved. ${r.requesterName} gets an invoice to pay.`
          : `Released to ${r.requesterName}.`
      );
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const [now] = useState(() => Date.now());
  const columns: readonly Column<SchemeRequest>[] = [
    {
      key: 'paper',
      header: 'Paper',
      cell: (r) => (
        <div className="flex flex-col">
          <span>{r.paperTitle}</span>
          <span className="text-body-s text-ink-3 font-mono">{r.paperReference}</span>
        </div>
      ),
    },
    {
      key: 'who',
      header: 'Asked by',
      cell: (r) => (
        <div className="flex flex-col">
          <span>{r.requesterName}</span>
          <span className="text-body-s text-ink-3">
            {r.role}
            {r.forLearnerName ? ` · for ${r.forLearnerName}` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      cell: (r) => <span className="text-body-s">{r.reason ?? '—'}</span>,
    },
    {
      key: 'when',
      header: 'Asked',
      cell: (r) => (
        <div className="flex flex-col">
          <span>{formatDateTime(r.requestedAt)}</span>
          {r.status === 'UnderReview' && r.reviewableFrom && Date.parse(r.reviewableFrom) > now ? (
            <span className="text-body-s text-ink-3">
              Reviewable from {formatDateTime(r.reviewableFrom)}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <div className="flex flex-col gap-1">
          <StatusPill tone={SCHEME_STATUS[r.status].tone}>
            {SCHEME_STATUS[r.status].label}
          </StatusPill>
          {r.approval ? (
            <span className="text-body-s text-ink-3">{APPROVAL[r.approval] ?? r.approval}</span>
          ) : null}
          {r.declineReason ? (
            <span className="text-body-s text-ink-3">{r.declineReason}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Decide',
      cell: (r) => {
        if (r.status !== 'UnderReview') return null;
        const waiting = r.reviewableFrom != null && Date.parse(r.reviewableFrom) > now;
        return (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={waiting || busy !== null}
              loading={busy === r.id}
              aria-label={`Approve the request from ${r.requesterName} for ${r.paperTitle}`}
              onClick={() => void approve(r)}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="neutral"
              disabled={busy !== null}
              aria-label={`Decline the request from ${r.requesterName} for ${r.paperTitle}`}
              onClick={() => setDeclining(r)}
            >
              Decline
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Marking-scheme requests"
        description="Buyers ask for a paper's marking scheme. Approve to release it (or send an invoice when the product prices schemes), or decline with a reason the buyer reads."
      />
      <Field label="Status" className="mb-5 w-56">
        <Select
          options={[
            { value: ANY, label: 'Any status' },
            ...(Object.keys(SCHEME_STATUS) as SchemeStatus[]).map((s) => ({
              value: s,
              label: SCHEME_STATUS[s].label,
            })),
          ]}
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        />
      </Field>
      <DataTable
        caption="Marking-scheme requests"
        captionHidden
        columns={columns}
        rows={queue.data?.data}
        rowKey={(r) => r.id}
        loading={queue.isPending}
        error={queue.isError ? queue.error : undefined}
        onRetry={() => void queue.refetch()}
        empty={
          <EmptyState title={status === 'UnderReview' ? 'Nothing to review' : 'No request matches'}>
            {status === 'UnderReview'
              ? 'Requests that need a decision appear here.'
              : 'Try another status.'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="requests"
            />
          ) : null
        }
      />
      {declining ? (
        <DeclineDialog request={declining} onClose={() => setDeclining(null)} onDone={refresh} />
      ) : null}
    </>
  );
}

function DeclineDialog({
  request: r,
  onClose,
  onDone,
}: {
  request: SchemeRequest;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const api = useApi();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decline() {
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST('/api/v1/admin/store/marking-scheme-requests/{id}/decline', {
        params: { path: { id: r.id } },
        body: { reason },
      });
      await onDone();
      toast.success(`Declined. ${r.requesterName} is told why.`);
      onClose();
    } catch (e) {
      setError(isApiError(e) ? (e.fieldErrors.reason?.[0] ?? e.message) : userMessage(e));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        title={`Decline ${r.requesterName}'s request?`}
        description={`For ${r.paperTitle}. They read your reason in their email and account.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="destructive" loading={busy} onClick={() => void decline()}>
              Decline
            </Button>
          </>
        }
      >
        <Field
          label="Reason"
          required
          hint="Say why and what they can do next, e.g. ask their teacher."
          error={error ?? undefined}
        >
          <Textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- reports

const GROUPING: Record<Grouping, string> = { Day: 'By day', Week: 'By week', Month: 'By month' };

function percent(value: number | string | null): string {
  return value == null ? '—' : `${Number(value)}%`;
}

function hours(value: number | string | null): string {
  if (value == null) return '—';
  const h = Number(value);
  return h < 48 ? `${h} hours` : `${Math.round(h / 24)} days`;
}

/** Staff Console → Store → Reports: sales over a period, by paper, subject, grade and county; marking schemes. */
export function StoreReports() {
  const api = useApi();
  const [from, setFrom] = useState(startOfMonth);
  const [to, setTo] = useState(today);
  const [groupBy, setGroupBy] = useState<Grouping>('Day');
  const [range, setRange] = useState({
    from: startOfMonth(),
    to: today(),
    groupBy: 'Day' as Grouping,
  });
  const [exporting, setExporting] = useState(false);
  const report = api.query.useQuery('get', '/api/v1/admin/store/report', {
    params: { query: range },
  });

  async function exportCsv() {
    setExporting(true);
    try {
      const { data, response } = await api.fetch.GET('/api/v1/admin/store/report/sales.csv', {
        params: { query: { from: range.from, to: range.to } },
        parseAs: 'blob',
      });
      await save(response, data, `Phronesis store sales ${range.from} to ${range.to}.csv`);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Store reports"
        description="Sales of papers and bundles in Kenyan time, both dates included, up to a year. A bundle's price is shared evenly between its papers."
        actions={
          <Button
            variant="secondary"
            loading={exporting}
            leadingIcon={<Download aria-hidden="true" />}
            onClick={() => void exportCsv()}
          >
            Export sales (CSV)
          </Button>
        }
      />
      <form
        className="mb-6 flex flex-wrap items-end gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setRange({ from, to, groupBy });
        }}
      >
        <Field label="From" className="w-44">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="To" className="w-44">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Sales over time" className="w-40">
          <Select
            options={(Object.keys(GROUPING) as Grouping[]).map((g) => ({
              value: g,
              label: GROUPING[g],
            }))}
            value={groupBy}
            onValueChange={(v) => setGroupBy(v as Grouping)}
          />
        </Field>
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>
      {report.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : report.isError ? (
        isApiError(report.error) && report.error.isValidation ? (
          <Alert tone="danger">{report.error.fieldErrors.to?.[0] ?? report.error.message}</Alert>
        ) : (
          <ErrorState error={report.error} onRetry={() => void report.refetch()} />
        )
      ) : (
        <ReportBody report={report.data} />
      )}
    </>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-line bg-paper flex flex-col gap-1 rounded-lg border p-4">
      <dt className="text-body-s text-ink-2">{label}</dt>
      <dd className="text-h2 text-ink font-bold tabular-nums">{value}</dd>
      {hint ? <dd className="text-body-s text-ink-3">{hint}</dd> : null}
    </div>
  );
}

function GroupTable({
  caption,
  first,
  rows,
}: {
  caption: string;
  first: string;
  rows: readonly GroupSales[];
}) {
  const columns: readonly Column<GroupSales>[] = [
    { key: 'name', header: first, cell: (g) => g.name },
    { key: 'orders', header: 'Orders', cell: (g) => Number(g.orders) },
    { key: 'copies', header: 'Copies', cell: (g) => Number(g.copies) },
    {
      key: 'revenue',
      header: 'Revenue',
      cell: (g) => <span className="tabular-nums">{formatKes(g.revenue)}</span>,
    },
  ];
  return (
    <Card>
      <CardHeader title={caption} />
      <CardBody>
        <DataTable
          caption={caption}
          captionHidden
          columns={columns}
          rows={rows}
          rowKey={(g) => g.key}
          empty={<p className="text-body-s text-ink-2">No sales in this period.</p>}
        />
      </CardBody>
    </Card>
  );
}

function ReportBody({ report: r }: { report: Report }) {
  const t = r.totals;
  const s = r.markingSchemes;
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Totals">
        <Stat
          label="Revenue"
          value={formatKes(t.revenue)}
          hint={Number(t.refunded) > 0 ? `${formatKes(t.refunded)} refunded` : undefined}
        />
        <Stat
          label="Paid orders"
          value={String(Number(t.orders))}
          hint={`${Number(t.buyers)} buyers`}
        />
        <Stat label="Copies sold" value={String(Number(t.copies))} />
        <Stat
          label="Preview to purchase"
          value={percent(t.conversionPercent)}
          hint={`${Number(t.previews)} previews`}
        />
      </dl>

      <Card>
        <CardHeader title="Sales over time" description={GROUPING[r.groupBy]} />
        <CardBody>
          <DataTable
            caption="Sales over time"
            captionHidden
            columns={[
              {
                key: 'start',
                header: r.groupBy === 'Day' ? 'Day' : r.groupBy === 'Week' ? 'Week from' : 'Month',
                cell: (p) => (r.groupBy === 'Month' ? p.start.slice(0, 7) : formatDate(p.start)),
              },
              { key: 'orders', header: 'Orders', cell: (p) => Number(p.orders) },
              { key: 'copies', header: 'Copies', cell: (p) => Number(p.copies) },
              {
                key: 'revenue',
                header: 'Revenue',
                cell: (p) => <span className="tabular-nums">{formatKes(p.revenue)}</span>,
              },
            ]}
            rows={r.periods}
            rowKey={(p) => p.start}
            empty={<p className="text-body-s text-ink-2">No sales in this period.</p>}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="By paper"
          description="Copies per 100 previews shows how often a preview leads to a sale."
        />
        <CardBody>
          <DataTable
            caption="Sales by paper"
            captionHidden
            columns={[
              {
                key: 'paper',
                header: 'Paper',
                cell: (p) => (
                  <div className="flex flex-col">
                    <span>{p.title}</span>
                    <span className="text-body-s text-ink-3 font-mono">{p.reference}</span>
                  </div>
                ),
              },
              { key: 'copies', header: 'Copies', cell: (p) => Number(p.copies) },
              {
                key: 'revenue',
                header: 'Revenue',
                cell: (p) => <span className="tabular-nums">{formatKes(p.revenue)}</span>,
              },
              { key: 'previews', header: 'Previews', cell: (p) => Number(p.previews) },
              {
                key: 'conversion',
                header: 'Preview to purchase',
                cell: (p) => percent(p.conversionPercent),
              },
            ]}
            rows={r.papers}
            rowKey={(p) => p.paperId}
            empty={
              <p className="text-body-s text-ink-2">
                No paper was previewed or sold in this period.
              </p>
            }
          />
        </CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <GroupTable caption="By subject" first="Subject" rows={r.subjects} />
        <GroupTable caption="By grade" first="Grade" rows={r.grades} />
        <GroupTable caption="By county" first="Buyer's county" rows={r.counties} />
      </div>

      <Card>
        <CardHeader title="Marking schemes" description="Requests made in this period." />
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Requested"
              value={String(Number(s.requested))}
              hint={`${Number(s.open)} still open`}
            />
            <Stat
              label="Released"
              value={String(Number(s.fulfilled))}
              hint={`${Number(s.declined)} declined · ${Number(s.cancelled)} withdrawn`}
            />
            <Stat
              label="Median review time"
              value={hours(s.medianReviewHours)}
              hint="From when review could start to the decision"
            />
            <Stat
              label="Median time to release"
              value={hours(s.medianFulfilmentHours)}
              hint={`Scheme revenue ${formatKes(s.revenue)}`}
            />
          </dl>
          <p className="text-body-s text-ink-2 mt-4">
            {Number(s.bundled)} included with the product · {Number(s.roleApproved)} for guardians
            or verified teachers · {Number(s.reviewed)} reviewed by staff
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
