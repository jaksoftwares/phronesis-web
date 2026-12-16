'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { save } from '@/features/commerce/orders';
import { isApiError, userMessage } from '@/lib/api/errors';
import {
  onAxis,
  periodName,
  periodTick,
  rowName,
  scale,
  written,
  type ReportGrouping,
  type ReportRow,
  type ReportTable,
  type ReportUnit,
  type Value,
} from './reports';

export interface Period {
  from: string;
  to: string;
}

/** One row of filters: the period, whatever else the report takes, and applying them. */
export function PeriodForm({
  value,
  onApply,
  children,
}: {
  value: Period;
  onApply: (period: Period) => void;
  children?: ReactNode;
}) {
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  return (
    <form
      className="mb-6 flex flex-wrap items-end gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (from && to) onApply({ from, to });
      }}
    >
      <Field label="From" className="w-44">
        <Input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
      </Field>
      <Field label="To" className="w-44">
        <Input type="date" required value={to} onChange={(e) => setTo(e.target.value)} />
      </Field>
      {children}
      <Button type="submit" variant="secondary">
        Show
      </Button>
    </form>
  );
}

/** What is wrong with the filters, in the API's words; anything else can be tried again. */
export function ReportError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (isApiError(error) && error.isValidation)
    return <Alert tone="danger">{Object.values(error.fieldErrors)[0]?.[0] ?? error.message}</Alert>;
  return <ErrorState error={error} onRetry={onRetry} />;
}

/** Saves a file from the API. `refused` may take over a failure by returning true. */
export function useDownload() {
  const [busy, setBusy] = useState(false);
  async function download(
    read: () => Promise<{ data?: unknown; response: Response }>,
    fileName: string,
    refused?: (error: unknown) => boolean
  ) {
    setBusy(true);
    try {
      const { data, response } = await read();
      await save(response, data, fileName);
    } catch (e) {
      if (!refused?.(e)) toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, download };
}

/** A headline figure. `hint` gives the period before, or what the figure counts. */
export function Figure({
  name,
  value,
  unit,
  hints = [],
  children,
}: {
  name: string;
  value: Value;
  unit: ReportUnit;
  hints?: readonly (string | null | undefined)[];
  children?: ReactNode;
}) {
  return (
    <div className="border-line bg-paper flex flex-col gap-1 rounded-lg border p-4">
      <dt className="text-body-s text-ink-2">{name}</dt>
      <dd className="text-h2 text-ink font-bold">{written(value, unit)}</dd>
      {hints.filter(Boolean).map((h) => (
        <dd key={h} className="text-body-s text-ink-3">
          {h}
        </dd>
      ))}
      {children}
    </div>
  );
}

/**
 * One measure over time. Pointing at a period shows its figure; the table that goes with every chart gives them all,
 * which is how people who can't see or point at the chart read it.
 */
export function ColumnChart({
  title,
  rows,
  column,
  unit,
  grouping,
}: {
  title: string;
  rows: readonly ReportRow[];
  /** Which of the rows' values to draw. */
  column: number;
  unit: ReportUnit;
  grouping: ReportGrouping;
}) {
  const [at, setAt] = useState<number | null>(null);
  const values = rows.map((r) => {
    const v = r.values[column];
    return v == null ? null : Number(v);
  });
  const marks = scale(
    values.filter((v) => v !== null),
    unit
  );
  const low = marks[0]!;
  const high = marks.at(-1)!;
  const place = (v: number) => ((v - low) / (high - low)) * 100;
  // At most six names along the bottom, so they never run into each other.
  const every = Math.max(1, Math.ceil(rows.length / 6));
  const pointed = at === null ? undefined : rows[at];

  return (
    <figure className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={`Column chart: ${title}, ${grouping === 'Day' ? 'day by day' : grouping === 'Week' ? 'week by week' : 'month by month'}. The table below has the figures.`}
        className="flex h-60 gap-3"
        onPointerLeave={() => setAt(null)}
      >
        <div aria-hidden="true" className="relative w-12 shrink-0">
          {marks.map((m) => (
            <span
              key={m}
              className="text-caption text-ink-3 absolute right-0 translate-y-1/2 tabular-nums"
              style={{ bottom: `${place(m)}%` }}
            >
              {onAxis(m, unit)}
            </span>
          ))}
        </div>
        <div aria-hidden="true" className="relative min-w-0 flex-1">
          {marks.map((m) => (
            <span
              key={m}
              className={`absolute inset-x-0 border-t ${m === 0 ? 'border-line-strong' : 'border-line'}`}
              style={{ bottom: `${place(m)}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {rows.map((r, i) => {
              const v = values[i] ?? null;
              return (
                <div
                  key={r.key}
                  data-testid="period"
                  className="relative h-full min-w-0 flex-1"
                  onPointerEnter={() => setAt(i)}
                  onPointerDown={() => setAt(i)}
                >
                  {v ? (
                    <span
                      className={`bg-crimson absolute inset-x-px mx-auto max-w-6 ${v > 0 ? 'rounded-t-sm' : 'rounded-b-sm'} ${at === null || at === i ? '' : 'opacity-50'}`}
                      style={{
                        bottom: `${place(Math.min(0, v))}%`,
                        height: `${Math.abs(place(v) - place(0))}%`,
                      }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
          {pointed && at !== null ? (
            <div
              className="border-line bg-paper text-body-s shadow-overlay pointer-events-none absolute top-0 z-10 flex flex-col rounded-md border px-3 py-2 whitespace-nowrap"
              style={
                at < rows.length / 2
                  ? { left: `${((at + 1) / rows.length) * 100}%` }
                  : { right: `${(1 - at / rows.length) * 100}%` }
              }
            >
              <strong className="text-ink">{written(values[at] ?? null, unit)}</strong>
              <span className="text-ink-2">{periodName(pointed.key, grouping)}</span>
            </div>
          ) : null}
        </div>
      </div>
      <div aria-hidden="true" className="text-caption text-ink-3 ml-15 flex">
        {rows.map((r, i) =>
          i % every === 0 ? (
            <span
              key={r.key}
              className="min-w-0 truncate"
              style={{ flexGrow: Math.min(every, rows.length - i), flexBasis: 0 }}
            >
              {periodTick(r.key, grouping)}
            </span>
          ) : null
        )}
      </div>
    </figure>
  );
}

/** A table of the API's making, with a bar behind its first measure so the largest stand out. */
export function ReportTableView({
  table,
  first,
  name = rowName,
  bars = false,
}: {
  table: ReportTable;
  first: string;
  name?: (row: ReportRow) => string;
  bars?: boolean;
}) {
  const largest = bars ? Math.max(0, ...table.rows.map((r) => Number(r.values[0] ?? 0))) : 0;
  const columns: readonly Column<ReportRow>[] = [
    { key: 'name', header: first, cell: (r) => name(r) },
    ...table.columns.map((c, i) => ({
      key: c.key,
      header: c.name,
      align: 'end' as const,
      cell: (r: ReportRow) => {
        const value = r.values[i] ?? null;
        return (
          <span className="flex flex-col items-end gap-1 tabular-nums">
            {written(value, c.unit)}
            {i === 0 && largest > 0 ? (
              <span aria-hidden="true" className="flex h-1.5 w-24 justify-end">
                <span
                  className="bg-crimson h-full rounded-l-sm"
                  style={{ width: `${Math.max(0, (Number(value ?? 0) / largest) * 100)}%` }}
                />
              </span>
            ) : null}
          </span>
        );
      },
    })),
  ];
  return (
    <DataTable
      caption={table.name}
      captionHidden
      columns={columns}
      rows={table.rows}
      rowKey={(r) => r.key}
      empty={<p className="text-body-s text-ink-2">Nothing in this period.</p>}
    />
  );
}
