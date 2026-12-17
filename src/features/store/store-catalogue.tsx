import NextLink from 'next/link';
import { Badge } from '@/components/ui/display';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { formatKes } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  EXAM_KINDS,
  PRODUCT_KINDS,
  SORTS,
  STORE_PAGE_SIZE,
  filtersOf,
  isFiltered,
  searchTitle,
  storeHref,
  type StoreFacetCounts,
  type StoreListing,
  type StorePage,
  type StoreSearch,
} from './store';

// Native controls so the search works before (or without) JavaScript; styled like the design system's.
const control =
  'h-11 w-full rounded-sm border border-line-strong bg-paper px-3 text-body text-ink hover:border-ink-3 focus-visible:border-crimson';

interface Option {
  value: string;
  label: string;
}

function FilterSelect({
  name,
  label,
  any,
  options,
  selected,
}: {
  name: string;
  label: string;
  any: string;
  options: Option[];
  selected?: string | number;
}) {
  const current = selected === undefined ? '' : String(selected);
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-body-s text-ink font-semibold">{label}</span>
      <select name={name} defaultValue={current} className={control}>
        <option value="">{any}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Options with how many products each would show; the chosen value stays even when nothing matches. */
function withCounts(
  counts: { value: string; count: number | string; label?: string }[],
  selected: string | number | undefined,
  label: (value: string) => string
): Option[] {
  const options = counts.map((c) => ({
    value: c.value,
    label: `${c.label ?? label(c.value)} (${Number(c.count)})`,
  }));
  const current = selected === undefined ? undefined : String(selected);
  if (current && !options.some((o) => o.value === current)) {
    options.unshift({ value: current, label: `${label(current)} (0)` });
  }
  return options;
}

function Filters({ search, facets }: { search: StoreSearch; facets: StoreFacetCounts | null }) {
  const f = facets ?? { grades: [], subjects: [], examKinds: [], years: [], terms: [] };
  const subjectName = (code: string) => f.subjects.find((s) => s.code === code)?.name ?? code;
  return (
    <form
      action="/exams"
      method="get"
      role="search"
      aria-label="Find exam papers"
      className="border-line bg-paper flex flex-col gap-4 rounded-lg border p-5"
    >
      <label className="flex flex-col gap-1.5">
        <span className="text-body-s text-ink font-semibold">Search</span>
        <input
          type="search"
          name="q"
          defaultValue={search.q ?? ''}
          maxLength={100}
          placeholder="e.g. mathematics mock"
          className={control}
        />
      </label>
      <FilterSelect
        name="grade"
        label="Grade"
        any="Any grade"
        selected={search.grade}
        options={withCounts(f.grades, search.grade, (v) => `Grade ${v}`)}
      />
      <FilterSelect
        name="subject"
        label="Subject"
        any="Any subject"
        selected={search.subject}
        options={withCounts(
          f.subjects.map((s) => ({ value: s.code, count: s.count, label: s.name })),
          search.subject,
          subjectName
        )}
      />
      <FilterSelect
        name="examKind"
        label="Exam type"
        any="Any exam type"
        selected={search.examKind}
        options={withCounts(
          f.examKinds,
          search.examKind,
          (v) => EXAM_KINDS[v as keyof typeof EXAM_KINDS]
        )}
      />
      <FilterSelect
        name="year"
        label="Year"
        any="Any year"
        selected={search.year}
        options={withCounts(f.years, search.year, (v) => v)}
      />
      <FilterSelect
        name="term"
        label="Term"
        any="Any term"
        selected={search.term}
        options={withCounts(f.terms, search.term, (v) => `Term ${v}`)}
      />
      <FilterSelect
        name="sort"
        label="Sort by"
        any={SORTS.Recommended}
        selected={search.sort === 'Recommended' ? undefined : search.sort}
        options={[
          { value: 'Newest', label: SORTS.Newest },
          { value: 'Popular', label: SORTS.Popular },
        ]}
      />
      <button type="submit" className={buttonVariants({ fullWidth: true })}>
        Show papers
      </button>
      {isFiltered(search) ? (
        <NextLink
          href={storeHref({ sort: search.sort, page: 1 })}
          className="text-body-s text-crimson self-center font-semibold hover:underline"
        >
          Clear filters
        </NextLink>
      ) : null}
    </form>
  );
}

function Price({ product: p }: { product: StoreListing }) {
  return p.saleOn ? (
    <p className="flex flex-wrap items-baseline gap-2">
      <span className="text-h3 text-ink font-semibold">{formatKes(p.priceNow)}</span>
      <s className="text-body-s text-ink-3">
        <span className="sr-only">was </span>
        {formatKes(p.price)}
      </s>
    </p>
  ) : (
    <p className="text-h3 text-ink font-semibold">{formatKes(p.priceNow)}</p>
  );
}

/** Grades, subjects and years in one line: "Grade 9 · Mathematics · 2024". */
export function listingFacts(p: StoreListing): string {
  return [
    p.grades.length > 0 ? `Grade ${p.grades.map(Number).join(', ')}` : null,
    p.subjects.map((s) => s.name).join(', ') || null,
    p.years.map(Number).join(', ') || null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function ProductCard({ product: p }: { product: StoreListing }) {
  const papers = Number(p.papers);
  return (
    <li className="border-line bg-paper flex flex-col gap-3 rounded-lg border p-5">
      <div className="flex flex-wrap gap-1.5">
        <Badge>{PRODUCT_KINDS[p.kind]}</Badge>
        {p.isFeatured ? <Badge tone="gold">Featured</Badge> : null}
        {p.isNew ? <Badge tone="info">New</Badge> : null}
        {p.saleOn ? <Badge tone="brand">On sale</Badge> : null}
      </div>
      <h2 className="font-heading text-h3 text-ink font-semibold">
        <NextLink
          href={`/exams/${p.slug}`}
          className="hover:text-crimson after:absolute after:inset-0"
        >
          {p.title}
        </NextLink>
      </h2>
      <p className="text-body-s text-ink-2">{listingFacts(p)}</p>
      <p className="text-body-s text-ink-3">
        {papers === 1 ? '1 paper' : `${papers} papers`}
        {p.examKinds.length > 0 ? ` · ${p.examKinds.map((k) => EXAM_KINDS[k]).join(', ')}` : ''}
      </p>
      <div className="mt-auto">
        <Price product={p} />
      </div>
    </li>
  );
}

function Pager({ search, totalPages }: { search: StoreSearch; totalPages: number }) {
  if (totalPages <= 1) return null;
  const link =
    'text-body text-crimson inline-flex min-h-11 items-center font-semibold hover:underline';
  return (
    <nav aria-label="Pages" className="mt-8 flex items-center justify-between gap-4">
      {search.page > 1 ? (
        <NextLink href={storeHref(search, { page: search.page - 1 })} rel="prev" className={link}>
          Previous page
        </NextLink>
      ) : (
        <span />
      )}
      <span className="text-body-s text-ink-3">
        Page {search.page} of {totalPages}
      </span>
      {search.page < totalPages ? (
        <NextLink href={storeHref(search, { page: search.page + 1 })} rel="next" className={link}>
          Next page
        </NextLink>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** The exam papers store: listed products filtered by the address's query, with counts for each filter. */
export function StoreCatalogue({
  search,
  page,
  facets,
}: {
  search: StoreSearch;
  page: StorePage | null;
  facets: StoreFacetCounts | null;
}) {
  const subjectName = facets?.subjects.find((s) => s.code === search.subject)?.name;
  const total = page ? Number(page.meta.pagination.totalItems) : 0;
  return (
    <>
      <header className="mb-8">
        <p className="eyebrow">Exam papers store</p>
        <h1 className="font-heading text-h1 text-ink sm:text-display-l mt-2 font-semibold">
          {searchTitle(search, subjectName)}
        </h1>
        <p className="text-body-l text-ink-2 mt-3 max-w-2xl">
          Past papers, mocks and end-of-term exams with marking schemes. Preview the first pages of
          any paper before you buy.
        </p>
      </header>
      <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
        <aside>
          <Filters search={search} facets={facets} />
        </aside>
        <section aria-labelledby="results" className="min-w-0">
          <h2 id="results" className="sr-only">
            Results
          </h2>
          {!page ? (
            <EmptyState title="The store couldn't be loaded">
              Please try again in a moment.
            </EmptyState>
          ) : page.data.length === 0 ? (
            <EmptyState
              title="No papers match"
              action={
                isFiltered(search) ? (
                  <NextLink
                    href={storeHref({ sort: search.sort, page: 1 })}
                    className={buttonVariants({ variant: 'secondary' })}
                  >
                    Clear filters
                  </NextLink>
                ) : undefined
              }
            >
              {isFiltered(search)
                ? 'Try fewer filters or other words.'
                : 'No papers are on sale right now.'}
            </EmptyState>
          ) : (
            <>
              <p className="text-body-s text-ink-3 mb-4" aria-live="polite">
                {total === 1 ? '1 product' : `${total} products`}
              </p>
              <ul className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-3', '[&>li]:relative')}>
                {page.data.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </ul>
              <Pager search={search} totalPages={Number(page.meta.pagination.totalPages)} />
            </>
          )}
        </section>
      </div>
    </>
  );
}

/** The API query for a search: its filters, sort and page. */
export function catalogueQuery(search: StoreSearch): Record<string, string> {
  return {
    ...filtersOf(search),
    sort: search.sort,
    page: String(search.page),
    size: String(STORE_PAGE_SIZE),
  };
}
