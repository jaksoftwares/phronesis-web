'use client';

import { Download } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Alert, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { useReferenceData } from '@/features/people/reference';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import {
  ColumnChart,
  Figure,
  PeriodForm,
  ReportError,
  ReportTableView,
  useDownload,
} from './report-parts';
import {
  GROUPINGS,
  periodName,
  REPORTS,
  startOfYearSoFar,
  today,
  type ReportGrouping,
  type ReportKind,
  type ReportView,
} from './reports';

const ANY = 'any';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Staff Console → Reports → one report: its figures, how they went, what they break down into, and the rows as CSV. */
export function ReportPage({ kind }: { kind: ReportKind }) {
  const api = useApi();
  const params = useSearchParams();
  const definition = REPORTS[kind];
  // Every report answers in the same shape, so one address stands in for all of them in the types.
  const path = `/api/v1/reports/${definition.slug}` as '/api/v1/reports/learners';
  const reference = useReferenceData();
  const plans = api.query.useQuery(
    'get',
    '/api/v1/plans',
    {},
    { enabled: definition.filters === 'plan' }
  );
  const given = (name: 'from' | 'to') => {
    const value = params.get(name);
    return value && DATE.test(value) ? value : null;
  };
  const [period, setPeriod] = useState(() => ({
    from: given('from') ?? startOfYearSoFar(),
    to: given('to') ?? today(),
  }));
  const [grouping, setGrouping] = useState<ReportGrouping>(given('from') ? 'Day' : 'Month');
  const [grade, setGrade] = useState(ANY);
  const [subject, setSubject] = useState(ANY);
  const [plan, setPlan] = useState(ANY);
  const [tooLarge, setTooLarge] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, download } = useDownload();

  const filters = {
    ...period,
    grade: grade === ANY ? undefined : Number(grade),
    subject: subject === ANY ? undefined : subject,
    plan: plan === ANY ? undefined : plan,
  };
  const report = api.query.useQuery('get', path, {
    params: { query: { ...filters, groupBy: grouping } },
  });
  const subjects = new Map(
    (reference.data?.grades ?? []).flatMap((g) => g.subjects.map((s) => [s.code, s.name] as const))
  );

  /** A change of filter may bring the rows back within what can be downloaded at once. */
  const filter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setTooLarge(false);
    };

  async function ask() {
    setAsking(true);
    try {
      await api.fetch.POST('/api/v1/reports/exports', {
        body: {
          kind,
          ...period,
          grade: filters.grade ?? null,
          subject: filters.subject ?? null,
          plan: filters.plan ?? null,
        },
      });
      toast.success('We’re making the file, and will tell you when it’s ready.');
      setTooLarge(false);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setAsking(false);
    }
  }

  return (
    <>
      <PageHeader
        title={definition.name}
        description={`${definition.description} Days are Kenyan days, both dates included, up to a year.`}
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: 'Reports', href: '/staff/reports' }, { label: definition.name }]}
          />
        }
        actions={
          <Button
            variant="secondary"
            loading={busy}
            leadingIcon={<Download aria-hidden="true" />}
            onClick={() =>
              void download(
                () =>
                  api.fetch.GET(`${path}/csv`, {
                    params: { query: filters },
                    parseAs: 'blob',
                  }),
                `Phronesis ${definition.slug} ${period.from} to ${period.to}.csv`,
                (e) => {
                  const large = isApiError(e) && e.code === 'reports.too_large';
                  if (large) setTooLarge(true);
                  return large;
                }
              )
            }
          >
            Download rows (CSV)
          </Button>
        }
      />
      <PeriodForm value={period} onApply={filter(setPeriod)}>
        <Field label="Over time" className="w-40">
          <Select
            value={grouping}
            onValueChange={(v) => setGrouping(v as ReportGrouping)}
            options={(Object.keys(GROUPINGS) as ReportGrouping[]).map((g) => ({
              value: g,
              label: GROUPINGS[g],
            }))}
          />
        </Field>
        {definition.filters === 'academic' ? (
          <>
            <Field label="Grade" className="w-40">
              <Select
                value={grade}
                onValueChange={filter(setGrade)}
                options={[
                  { value: ANY, label: 'Any grade' },
                  ...(reference.data?.grades ?? []).map((g) => ({
                    value: String(Number(g.number)),
                    label: g.name,
                  })),
                ]}
              />
            </Field>
            <Field label="Subject" className="w-56">
              <Select
                value={subject}
                onValueChange={filter(setSubject)}
                options={[
                  { value: ANY, label: 'Any subject' },
                  ...[...subjects].map(([value, label]) => ({ value, label })),
                ]}
              />
            </Field>
          </>
        ) : null}
        {definition.filters === 'plan' ? (
          <Field label="Plan on sale" className="w-56">
            <Select
              value={plan}
              onValueChange={filter(setPlan)}
              options={[
                { value: ANY, label: 'Any plan' },
                ...(plans.data ?? []).map((p) => ({ value: p.code, label: p.name })),
              ]}
            />
          </Field>
        ) : null}
      </PeriodForm>
      {tooLarge ? (
        <Alert tone="info" title="Too many rows to download at once" className="mb-6 max-w-3xl">
          <div className="flex flex-col items-start gap-3">
            <p>
              We can make the file for you in the background, and tell you when it’s ready under{' '}
              <TextLink href="/staff/reports/exports">Report files</TextLink>.
            </p>
            <Button size="sm" loading={asking} onClick={() => void ask()}>
              Make the file
            </Button>
          </div>
        </Alert>
      ) : null}
      {report.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : report.isError ? (
        <ReportError error={report.error} onRetry={() => void report.refetch()} />
      ) : (
        <ReportBody report={report.data} />
      )}
    </>
  );
}

function ReportBody({ report: r }: { report: ReportView }) {
  const [chosen, setChosen] = useState(r.periods.columns[0]?.key ?? '');
  const index = Math.max(
    0,
    r.periods.columns.findIndex((c) => c.key === chosen)
  );
  const column = r.periods.columns[index];

  return (
    <div className="flex flex-col gap-6">
      <dl aria-label="Figures" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {r.figures.map((f) => (
          <Figure
            key={f.key}
            name={f.now ? `${f.name} now` : f.name}
            value={f.value}
            unit={f.unit}
            hints={[f.note]}
          />
        ))}
      </dl>
      {column ? (
        <Card>
          <CardHeader title={`${column.name} over time`} description={GROUPINGS[r.groupBy]} />
          <CardBody className="flex flex-col gap-5">
            {r.periods.columns.length > 1 ? (
              <Field label="Show" className="max-w-xs">
                <Select
                  value={column.key}
                  onValueChange={setChosen}
                  options={r.periods.columns.map((c) => ({ value: c.key, label: c.name }))}
                />
              </Field>
            ) : null}
            <ColumnChart
              title={column.name}
              rows={r.periods.rows}
              column={index}
              unit={column.unit}
              grouping={r.groupBy}
            />
            <details>
              <summary className="text-body-s text-crimson cursor-pointer font-semibold">
                See the figures as a table
              </summary>
              <div className="mt-3">
                <ReportTableView
                  table={r.periods}
                  first={r.groupBy === 'Month' ? 'Month' : r.groupBy === 'Week' ? 'Week' : 'Day'}
                  name={(row) => periodName(row.key, r.groupBy)}
                />
              </div>
            </details>
          </CardBody>
        </Card>
      ) : null}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {r.breakdowns.map((t) => (
          <Card key={t.key} className="min-w-0">
            <CardHeader title={t.name} />
            <CardBody>
              <ReportTableView table={t} first="Name" bars />
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
