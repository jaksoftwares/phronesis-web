import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import NextLink from 'next/link';
import { Fragment } from 'react';
import { cn } from '@/lib/utils';

/* ---------- Breadcrumbs ---------- */

export interface Crumb {
  label: string;
  href?: string;
}

/** The last crumb is the current page (not a link). */
export function Breadcrumbs({ items, className }: { items: readonly Crumb[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="text-body-s text-ink-3 flex flex-wrap items-center gap-1.5">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <Fragment key={`${item.label}-${index}`}>
              <li>
                {item.href && !last ? (
                  <NextLink
                    href={item.href}
                    className="hover:text-crimson rounded-sm hover:underline"
                  >
                    {item.label}
                  </NextLink>
                ) : (
                  <span
                    className={last ? 'text-ink-2 font-semibold' : undefined}
                    aria-current={last ? 'page' : undefined}
                  >
                    {item.label}
                  </span>
                )}
              </li>
              {!last ? (
                <li aria-hidden="true">
                  <ChevronRight className="size-3.5" />
                </li>
              ) : null}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

/* ---------- Pagination ---------- */

/** Pages to show: first, last, current ±1, with gaps. */
export function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  const pages = new Set(
    [1, totalPages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages)
  );
  const sorted = [...pages].sort((a, b) => a - b);
  const result: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    const previous = sorted[i - 1];
    if (i > 0 && previous !== undefined && p - previous > 1) result.push('gap');
    result.push(p);
  });
  return result;
}

const pageButton =
  'inline-flex h-10 min-w-10 items-center justify-center rounded-md px-3 text-body-s font-semibold disabled:pointer-events-none disabled:opacity-40';

/** Matches the API's page envelope (`meta.pagination`). Pages are 1-based. */
export function Pagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
  itemLabel = 'results',
  className,
}: {
  page: number;
  totalPages: number;
  totalItems?: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  className?: string;
}) {
  if (totalPages <= 1) {
    return totalItems !== undefined ? (
      <p className={cn('text-body-s text-ink-3', className)}>
        {totalItems} {itemLabel}
      </p>
    ) : null;
  }
  return (
    <nav
      aria-label="Pagination"
      className={cn('flex flex-wrap items-center justify-between gap-3', className)}
    >
      {totalItems !== undefined ? (
        <p className="text-body-s text-ink-3">
          {totalItems} {itemLabel} · page {page} of {totalPages}
        </p>
      ) : (
        <span />
      )}
      <ul className="flex items-center gap-1">
        <li>
          <button
            type="button"
            className={cn(pageButton, 'text-ink-2 hover:bg-parchment-2')}
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
        </li>
        {pageWindow(page, totalPages).map((p, i) =>
          p === 'gap' ? (
            <li key={`gap-${i}`} aria-hidden="true" className="text-ink-3 px-1">
              …
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                aria-label={`Page ${p}`}
                className={cn(
                  pageButton,
                  p === page ? 'bg-crimson text-on-crimson' : 'text-ink-2 hover:bg-parchment-2'
                )}
              >
                {p}
              </button>
            </li>
          )
        )}
        <li>
          <button
            type="button"
            className={cn(pageButton, 'text-ink-2 hover:bg-parchment-2')}
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </nav>
  );
}

/* ---------- Stepper ---------- */

/** Progress through a multi-step flow (teacher application, checkout). `current` is 0-based. */
export function Stepper({
  steps,
  current,
  className,
}: {
  steps: readonly string[];
  current: number;
  className?: string;
}) {
  return (
    <ol className={cn('flex w-full items-start gap-2', className)} aria-label="Progress">
      {steps.map((step, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'upcoming';
        return (
          <li
            key={step}
            className="flex min-w-0 flex-1 flex-col gap-2"
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <div
              className={cn('h-1 rounded-full', state === 'upcoming' ? 'bg-line' : 'bg-crimson')}
            />
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'text-caption flex size-6 shrink-0 items-center justify-center rounded-full font-bold',
                  state === 'done' && 'bg-crimson text-on-crimson',
                  state === 'current' && 'border-crimson text-crimson border-2',
                  state === 'upcoming' && 'border-line-strong text-ink-3 border'
                )}
              >
                {state === 'done' ? (
                  <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={cn(
                  'text-body-s truncate',
                  state === 'upcoming' ? 'text-ink-3' : 'text-ink font-semibold'
                )}
              >
                {step}
                <span className="sr-only">
                  {state === 'done' ? ' (completed)' : state === 'current' ? ' (current step)' : ''}
                </span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
