'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { DataTable, type Column, type SortState } from '@/components/ui/table';
import { useReferenceData } from '@/features/people/reference';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { isReleasedBy } from '@/lib/feature-gate';
import { Figure, PeriodForm, ReportError, useDownload } from './report-parts';
import {
  COUNTY_FEATURES,
  NOTHING,
  SERVICE_FEATURES,
  startOfMonth,
  today,
  written,
  type ReportRow,
  type ReportTable,
  type Value,
} from './reports';

type Schemas = components['schemas'];

const crumbs = (label: string) => (
  <Breadcrumbs items={[{ label: 'Reports', href: '/staff/reports' }, { label }]} />
);

const thisMonth = () => ({ from: startOfMonth(), to: today() });

/** Staff Console → Reports → By county: people, sales and class activity, every county listed. */
export function Counties() {
  const api = useApi();
  const features = useEnabledFeatures();
  const [period, setPeriod] = useState(thisMonth);
  const { busy, download } = useDownload();
  const counties = api.query.useQuery('get', '/api/v1/reports/counties', {
    params: { query: period },
  });
  const columns = (counties.data?.counties.columns ?? [])
    .map((column, index) => ({ column, index }))
    .filter(({ column }) => isReleasedBy(COUNTY_FEATURES[column.key], (f) => features.has(f)));

  return (
    <>
      <PageHeader
        title="By county"
        description="People, sales and class activity by the county on each person’s profile."
        breadcrumbs={crumbs('By county')}
        actions={
          <Button
            variant="secondary"
            loading={busy}
            leadingIcon={<Download aria-hidden="true" />}
            onClick={() =>
              void download(
                () =>
                  api.fetch.GET('/api/v1/reports/counties/csv', {
                    params: { query: period },
                    parseAs: 'blob',
                  }),
                `Phronesis counties ${period.from} to ${period.to}.csv`
              )
            }
          >
            Download (CSV)
          </Button>
        }
      />
      <PeriodForm value={period} onApply={setPeriod} />
      {counties.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : counties.isError ? (
        <ReportError error={counties.error} onRetry={() => void counties.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          <section aria-labelledby="kenya" className="flex flex-col gap-3">
            <h2 id="kenya" className="font-heading text-h3 text-ink">
              All of Kenya
            </h2>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {columns.map(({ column: c, index }) => (
                <Figure
                  key={c.key}
                  name={c.name}
                  value={counties.data.totals[index] ?? null}
                  unit={c.unit}
                />
              ))}
            </dl>
          </section>
          <CountyTable
            table={{
              ...counties.data.counties,
              columns: columns.map((c) => c.column),
              rows: counties.data.counties.rows.map((r) => ({
                ...r,
                values: columns.map((c) => r.values[c.index] ?? null),
              })),
            }}
          />
        </div>
      )}
    </>
  );
}

const NAME = 'name';

function CountyTable({ table }: { table: ReportTable }) {
  const [sort, setSort] = useState<SortState>({ by: NAME, direction: 'asc' });
  const index = table.columns.findIndex((c) => c.key === sort.by);
  const way = sort.direction === 'asc' ? 1 : -1;
  const rows = table.rows.toSorted((a, b) =>
    index < 0
      ? way * a.name.localeCompare(b.name)
      : way * (Number(a.values[index] ?? 0) - Number(b.values[index] ?? 0)) ||
        a.name.localeCompare(b.name)
  );
  const columns: readonly Column<ReportRow>[] = [
    { key: NAME, header: 'County', sortable: true, cell: (r) => r.name },
    ...table.columns.map((c, i) => ({
      key: c.key,
      header: c.name,
      sortable: true,
      align: 'end' as const,
      cell: (r: ReportRow) => (
        <span className="tabular-nums">{written(r.values[i] ?? null, c.unit)}</span>
      ),
    })),
  ];
  return (
    <DataTable
      caption="Figures by county"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.key}
      sort={sort}
      onSortChange={setSort}
    />
  );
}

const ANY = 'any';
type CoverageSubject = Schemas['CoverageSubject'];
type CoverageCell = Schemas['CoverageCell'];

/** Staff Console → Reports → Teacher coverage: learners and teachers for each subject, the widest gaps first. */
export function Coverage() {
  const api = useApi();
  const reference = useReferenceData();
  const { busy, download } = useDownload();
  const [grade, setGrade] = useState(ANY);
  const [county, setCounty] = useState(ANY);
  const [open, setOpen] = useState<string | null>(null);
  const filters = {
    grade: grade === ANY ? undefined : Number(grade),
    county: county === ANY ? undefined : Number(county),
  };
  const coverage = api.query.useQuery('get', '/api/v1/reports/coverage', {
    params: { query: filters },
  });
  const national = county === ANY;
  const chosen = national ? coverage.data?.subjects.find((s) => s.code === open) : undefined;

  const columns: readonly Column<CoverageSubject>[] = [
    {
      key: 'subject',
      header: 'Subject',
      cell: (s) => (
        <span className="flex flex-wrap items-center gap-2">
          {s.name}
          {Number(s.learners) > 0 && Number(s.teachers) === 0 ? (
            <Badge tone="warning">No teacher</Badge>
          ) : null}
        </span>
      ),
    },
    number('learners', 'Active learners', (s) => s.learners),
    number('teachers', 'Active teachers', (s) => s.teachers),
    number('each', 'Learners to a teacher', (s) => s.learnersPerTeacher),
    ...(national
      ? [
          number<CoverageSubject>(
            'without',
            'Counties with learners and no teacher',
            (s) => s.countiesWithoutTeacher
          ),
          {
            key: 'open',
            header: <span className="sr-only">Counties</span>,
            align: 'end' as const,
            cell: (s: CoverageSubject) => (
              <Button
                size="sm"
                variant="tertiary"
                aria-label={`${s.name} by county`}
                onClick={() => setOpen(s.code)}
              >
                By county
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Teacher coverage"
        description="Active learners taking each subject, and active teachers approved for it, as things stand now. Classes are online, so this shows where to recruit, not who goes untaught."
        breadcrumbs={crumbs('Teacher coverage')}
        actions={
          <Button
            variant="secondary"
            loading={busy}
            leadingIcon={<Download aria-hidden="true" />}
            onClick={() =>
              void download(
                () =>
                  api.fetch.GET('/api/v1/reports/coverage/csv', {
                    params: { query: filters },
                    parseAs: 'blob',
                  }),
                `Phronesis teacher coverage ${today()}.csv`
              )
            }
          >
            Download (CSV)
          </Button>
        }
      />
      <div className="mb-6 flex flex-wrap gap-4">
        <Field label="Grade" className="w-48">
          <Select
            value={grade}
            onValueChange={setGrade}
            options={[
              { value: ANY, label: 'Any grade' },
              ...(reference.data?.grades ?? []).map((g) => ({
                value: String(Number(g.number)),
                label: g.name,
              })),
            ]}
          />
        </Field>
        <Field label="County" className="w-56">
          <Select
            value={county}
            onValueChange={setCounty}
            options={[
              { value: ANY, label: 'All of Kenya' },
              ...(reference.data?.counties ?? []).map((c) => ({
                value: String(Number(c.code)),
                label: c.name,
              })),
            ]}
          />
        </Field>
      </div>
      {coverage.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : coverage.isError ? (
        <ReportError error={coverage.error} onRetry={() => void coverage.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          {chosen ? (
            <Card>
              <CardHeader
                title={`${chosen.name} by county`}
                description="Counties with a learner or a teacher of it."
                action={
                  <Button size="sm" variant="neutral" onClick={() => setOpen(null)}>
                    Close
                  </Button>
                }
              />
              <CardBody>
                <DataTable
                  caption={`${chosen.name} by county`}
                  columns={[
                    { key: 'county', header: 'County', cell: (c: CoverageCell) => c.county },
                    number<CoverageCell>('learners', 'Active learners', (c) => c.learners),
                    number<CoverageCell>('teachers', 'Active teachers', (c) => c.teachers),
                  ]}
                  rows={coverage.data.cells.filter((c) => c.subjectCode === chosen.code)}
                  rowKey={(c) => String(c.countyCode)}
                  empty={<p className="text-body-s text-ink-2">Nobody takes or teaches it yet.</p>}
                />
              </CardBody>
            </Card>
          ) : null}
          <DataTable
            caption="Learners and teachers by subject"
            columns={columns}
            rows={coverage.data.subjects}
            rowKey={(s) => s.code}
          />
        </div>
      )}
    </>
  );
}

function number<T>(key: string, header: string, value: (row: T) => Value): Column<T> {
  return {
    key,
    header,
    align: 'end',
    cell: (row) => <span className="tabular-nums">{written(value(row), 'Count')}</span>,
  };
}

type ServiceLevel = Schemas['ServiceLevel'];

const hours = (value: Value) =>
  value === null ? NOTHING : Number(value) === 1 ? '1 hour' : `${written(value, 'Count')} hours`;

/** Staff Console → Reports → Service levels: how quickly work is done, against the target where there is one. */
export function ServiceLevels() {
  const features = useEnabledFeatures();
  const [period, setPeriod] = useState(thisMonth);
  const levels = useApi().query.useQuery('get', '/api/v1/reports/service-levels', {
    params: { query: period },
  });

  const text = (
    key: string,
    header: string,
    cell: Column<ServiceLevel>['cell']
  ): Column<ServiceLevel> => ({ key, header, align: 'end', cell });

  return (
    <>
      <PageHeader
        title="Service levels"
        description="How quickly work was finished in the period, and what is waiting now. Times are working hours: Monday to Friday, 8 am to 5 pm."
        breadcrumbs={crumbs('Service levels')}
      />
      <PeriodForm value={period} onApply={setPeriod} />
      {levels.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : levels.isError ? (
        <ReportError error={levels.error} onRetry={() => void levels.refetch()} />
      ) : (
        <DataTable
          caption="Service levels"
          columns={[
            {
              key: 'name',
              header: 'Work',
              cell: (l) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{l.name}</span>
                  <span className="text-ink-3">{l.target ?? 'No target set'}</span>
                </span>
              ),
            },
            text('finished', 'Finished', (l) => written(l.finished, 'Count')),
            text('onTime', 'On time', (l) => written(l.onTimePercent, 'Percent')),
            text('median', 'Half done within', (l) => hours(l.medianHours)),
            text('slowest', 'Nine in ten within', (l) => hours(l.slowestTenthHours)),
            text('waiting', 'Waiting now', (l) => written(l.waiting, 'Count')),
            text('overdue', 'Overdue now', (l) =>
              Number(l.overdue ?? 0) > 0 ? (
                <Badge tone="danger">{written(l.overdue, 'Count')}</Badge>
              ) : (
                written(l.overdue, 'Count')
              )
            ),
            text('longest', 'Longest wait now', (l) => hours(l.longestWaitHours)),
          ]}
          rows={levels.data.levels.filter((l) =>
            isReleasedBy(SERVICE_FEATURES[l.key], (f) => features.has(f))
          )}
          rowKey={(l) => l.key}
        />
      )}
    </>
  );
}
