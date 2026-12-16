'use client';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from './display';
import { ScrollArea } from './scroll-area';
import { EmptyState, ErrorState } from './states';

export type SortDirection = 'asc' | 'desc';

export interface SortState {
  /** Column key, sent to the API as `sortBy`. */
  by: string;
  direction: SortDirection;
}

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Sortable on the server via `sortBy=<key>`. */
  sortable?: boolean;
  align?: 'start' | 'end';
  className?: string;
}

export interface DataTableProps<T> {
  /** Visible caption or an accessible name for the table. */
  caption: string;
  captionHidden?: boolean;
  columns: readonly Column<T>[];
  rows: readonly T[] | undefined;
  rowKey: (row: T) => string;
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  empty?: ReactNode;
  footer?: ReactNode;
}

/**
 * Data table with server-side sorting and the four designed states: loading (skeleton rows),
 * error (with retry), empty (with next action) and data. Scrolls horizontally on small screens.
 */
export function DataTable<T>({
  caption,
  captionHidden = true,
  columns,
  rows,
  rowKey,
  sort,
  onSortChange,
  loading,
  error,
  onRetry,
  empty,
  footer,
}: DataTableProps<T>) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />;

  function toggle(key: string) {
    if (!onSortChange) return;
    onSortChange(
      sort?.by === key
        ? { by: key, direction: sort.direction === 'asc' ? 'desc' : 'asc' }
        : { by: key, direction: 'asc' }
    );
  }

  const showEmpty = !loading && rows !== undefined && rows.length === 0;

  return (
    <div className="flex flex-col gap-3">
      <ScrollArea label={caption} className="border-line bg-paper rounded-md border">
        <table
          className="text-body-s w-full border-collapse text-left"
          aria-busy={loading || undefined}
        >
          <caption
            className={cn('text-ink px-4 py-3 text-left font-semibold', captionHidden && 'sr-only')}
          >
            {caption}
          </caption>
          <thead className="bg-parchment-2">
            <tr>
              {columns.map((column) => {
                const active = sort?.by === column.key;
                const ariaSort = active
                  ? sort.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : column.sortable
                    ? 'none'
                    : undefined;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cn(
                      'text-ink-2 px-4 py-2.5 font-semibold whitespace-nowrap',
                      column.align === 'end' && 'text-right',
                      column.className
                    )}
                  >
                    {column.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => toggle(column.key)}
                        className={cn(
                          'hover:text-ink -mx-1 inline-flex items-center gap-1 rounded-sm px-1',
                          active && 'text-ink'
                        )}
                      >
                        {column.header}
                        {active ? (
                          sort.direction === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="size-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={`skeleton-${i}`} className="border-line border-t">
                    {columns.map((column) => (
                      <td key={column.key} className="px-4 py-3.5">
                        <Skeleton className="h-4 w-full max-w-40" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((row) => (
                  <tr key={rowKey(row)} className="border-line hover:bg-parchment border-t">
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          'text-ink px-4 py-3',
                          column.align === 'end' && 'text-right',
                          column.className
                        )}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
        {showEmpty ? (
          <div className="border-line border-t">
            {empty ?? <EmptyState title="Nothing to show yet" />}
          </div>
        ) : null}
      </ScrollArea>
      {footer}
    </div>
  );
}
