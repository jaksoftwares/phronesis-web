'use client';

import { Download } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Alert, Card, CardBody, CardHeader, StatusPill, type Tone } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FileUpload } from '@/components/ui/file-upload';
import { Input } from '@/components/ui/input';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime, formatKes } from '@/lib/format';
import { save } from './orders';

type Report = components['schemas']['ReconciliationReport'];
type Line = components['schemas']['ReconciliationLine'];
type Outcome = components['schemas']['ReconciliationOutcome'];
type ExportKind = components['schemas']['FinanceExport'];

const MAX_BYTES = 5 * 1024 * 1024;

const OUTCOME: Record<Outcome, { label: string; tone: Tone; help: string }> = {
  Matched: { label: 'Matched', tone: 'success', help: 'Confirmed for the same amount.' },
  AmountDiffers: {
    label: 'Amount differs',
    tone: 'warning',
    help: 'Recorded for a different amount than the statement shows.',
  },
  AwaitingCheck: {
    label: 'Waiting to be checked',
    tone: 'info',
    help: 'The payer reported it; confirm it in Payments to check.',
  },
  ReportedButRejected: {
    label: 'Rejected, but on the statement',
    tone: 'danger',
    help: 'The money arrived but the report was rejected. Check the rejection.',
  },
  NotReported: {
    label: 'Not reported',
    tone: 'warning',
    help: 'Money arrived that nobody reported. The account number may name the invoice.',
  },
  MissingFromStatement: {
    label: 'Not on the statement',
    tone: 'danger',
    help: 'Confirmed in Phronesis but not on the statement. Check this first.',
  },
  RefundMatched: { label: 'Refund matched', tone: 'success', help: 'A recorded refund.' },
  RefundNotRecorded: {
    label: 'Refund not recorded',
    tone: 'warning',
    help: 'Money sent out that no recorded refund carries.',
  },
  RefundMissingFromStatement: {
    label: 'Refund not on the statement',
    tone: 'danger',
    help: 'Recorded as refunded but not on the statement.',
  },
};

const settled = (o: Outcome) => o === 'Matched' || o === 'RefundMatched';

/** Staff Console → Finance → Reconciliation: the Paybill statement against Phronesis, and CSV exports. */
export function Reconciliation() {
  const api = useApi();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [problemsOnly, setProblemsOnly] = useState(true);

  const upload = (chosen: File) => () => {
    const form = new FormData();
    form.append('statement', chosen);
    return form;
  };

  async function reconcile() {
    if (!file) return setError('Choose the statement CSV first.');
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/admin/reconciliation', {
        params: { query: {} },
        body: {} as never,
        bodySerializer: upload(file),
      });
      setReport(data ?? null);
    } catch (e) {
      setReport(null);
      setError(
        isApiError(e)
          ? (e.fieldErrors.file?.[0] ?? e.fieldErrors.statement?.[0] ?? e.message)
          : userMessage(e)
      );
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!file) return;
    try {
      const { data, response } = await api.fetch.POST('/api/v1/admin/reconciliation', {
        params: { query: { format: 'csv' } },
        body: {} as never,
        bodySerializer: upload(file),
        parseAs: 'blob',
      });
      await save(response, data, 'Phronesis reconciliation.csv');
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  const columns: readonly Column<Line>[] = [
    {
      key: 'outcome',
      header: 'Outcome',
      cell: (l) => (
        <div className="flex flex-col gap-1">
          <StatusPill tone={OUTCOME[l.outcome].tone}>{OUTCOME[l.outcome].label}</StatusPill>
          {settled(l.outcome) ? null : (
            <span className="text-body-s text-ink-2">{OUTCOME[l.outcome].help}</span>
          )}
        </div>
      ),
    },
    {
      key: 'code',
      header: 'M-PESA code',
      cell: (l) => <span className="font-mono">{l.code}</span>,
    },
    { key: 'at', header: 'Time', cell: (l) => (l.at ? formatDateTime(l.at) : null) },
    {
      key: 'statement',
      header: 'Statement',
      cell: (l) =>
        l.statementAmount != null ? (
          <span className="tabular-nums">{formatKes(l.statementAmount)}</span>
        ) : null,
    },
    {
      key: 'recorded',
      header: 'Phronesis',
      cell: (l) =>
        l.recordedAmount != null ? (
          <span className="tabular-nums">{formatKes(l.recordedAmount)}</span>
        ) : null,
    },
    {
      key: 'invoice',
      header: 'Invoice',
      cell: (l) =>
        l.orderId && l.reference ? (
          <NextLink
            href={`/staff/orders/${l.orderId}`}
            className="text-crimson font-semibold hover:underline"
          >
            {l.reference}
          </NextLink>
        ) : (
          (l.account ?? null)
        ),
    },
    { key: 'party', header: 'From or to', cell: (l) => l.otherParty ?? null },
  ];

  const rows = report ? report.lines.filter((l) => !problemsOnly || !settled(l.outcome)) : [];

  return (
    <>
      <PageHeader
        title="Reconciliation"
        description="Check the M-PESA Paybill statement against what Phronesis recorded: every payment in by its M-PESA code, and every refund out. Nothing is changed here."
      />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader
            title="Paybill statement"
            description="Export the statement as CSV from the M-PESA organisation portal for the period you're closing."
          />
          <CardBody>
            <div className="flex flex-col items-start gap-4">
              <Field label="Statement (CSV)" error={error} className="w-full max-w-xl">
                <FileUpload
                  accept={['.csv']}
                  maxBytes={MAX_BYTES}
                  value={file}
                  onValueChange={(f) => {
                    setFile(f);
                    setReport(null);
                    setError(null);
                  }}
                  onReject={setError}
                />
              </Field>
              <Button loading={busy} onClick={() => void reconcile()}>
                Reconcile
              </Button>
            </div>
          </CardBody>
        </Card>

        {report ? (
          <Card>
            <CardHeader
              title={`${formatDateTime(report.from)} to ${formatDateTime(report.to)}`}
              description={`${Number(report.statementLines)} statement lines: ${formatKes(report.paidIn)} in, ${formatKes(report.withdrawn)} out.`}
              action={
                <Button variant="neutral" onClick={() => void download()}>
                  <Download aria-hidden="true" className="size-4" /> Download CSV
                </Button>
              }
            />
            <CardBody>
              <div className="flex flex-col gap-4">
                {Number(report.problems) === 0 ? (
                  <Alert tone="success" title="Everything matches">
                    Every payment and refund on the statement is recorded in Phronesis.
                  </Alert>
                ) : (
                  <Alert tone="warning" title={`${Number(report.problems)} to look into`}>
                    Work through these before closing the period.
                  </Alert>
                )}
                <Switch
                  label="Only what needs looking into"
                  checked={problemsOnly}
                  onCheckedChange={setProblemsOnly}
                />
                <DataTable
                  caption="Reconciliation"
                  captionHidden
                  columns={columns}
                  rows={rows}
                  rowKey={(l) => `${l.outcome}-${l.code}`}
                  empty={<p className="text-body-s text-ink-2">Nothing to look into.</p>}
                />
              </div>
            </CardBody>
          </Card>
        ) : null}

        <ExportsCard />
      </div>
    </>
  );
}

function ExportsCard() {
  const api = useApi();
  const today = new Date();
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [from, setFrom] = useState(iso(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [to, setTo] = useState(iso(today));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ExportKind | null>(null);

  async function download(kind: ExportKind) {
    setBusy(kind);
    setError(null);
    try {
      const { data, response } = await api.fetch.GET('/api/v1/admin/finance-exports/{kind}', {
        params: { path: { kind }, query: { from, to } },
        parseAs: 'blob',
      });
      await save(response, data, `Phronesis ${kind.toLowerCase()}.csv`);
    } catch (e) {
      setError(isApiError(e) ? (e.fieldErrors.to?.[0] ?? e.message) : userMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Exports"
        description="CSV files for the books, in Kenyan time, both dates included, up to a year. They include names and emails: keep them safe."
      />
      <CardBody>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-4">
            <Field label="From" className="w-44">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To" className="w-44" error={error}>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['Orders', 'Orders issued'],
                ['Payments', 'Payments reported'],
                ['Refunds', 'Refunds'],
              ] as const
            ).map(([kind, label]) => (
              <Button
                key={kind}
                variant="neutral"
                loading={busy === kind}
                onClick={() => void download(kind)}
              >
                <Download aria-hidden="true" className="size-4" /> {label}
              </Button>
            ))}
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
