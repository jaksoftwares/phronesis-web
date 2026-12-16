import type { components } from '@/lib/api/schema';
import { EXAM_KINDS } from '@/features/content/content';

export type StoreListing = components['schemas']['StoreListing'];
export type StoreProductPage = components['schemas']['StoreProductPage'];
export type StoreFacetCounts = components['schemas']['StoreFacetCounts'];
export type StorePaper = components['schemas']['StorePaperView'];
export type StoreSitemapEntry = components['schemas']['StoreSitemapEntry'];
export type StorePage = components['schemas']['PageEnvelopeOfStoreListing'];
export type ExamKind = components['schemas']['ExamKind'];
export type StoreProductKind = components['schemas']['StoreProductKind'];
export type StoreSort = NonNullable<components['schemas']['StoreSort']>;

export const STORE_PAGE_SIZE = 24;

export const PRODUCT_KINDS: Record<StoreProductKind, string> = {
  Paper: 'Single paper',
  SubjectBundle: 'Subject bundle',
  GradeTermBundle: 'Grade and term bundle',
  FullSet: 'Full set',
};

export const SORTS: Record<StoreSort, string> = {
  Recommended: 'Recommended',
  Newest: 'Newest',
  Popular: 'Most popular',
};

export { EXAM_KINDS };

/** What a buyer asked for, read from the address so every search is a link that can be shared and indexed. */
export interface StoreSearch {
  q?: string;
  grade?: number;
  subject?: string;
  examKind?: ExamKind;
  year?: number;
  term?: number;
  sort: StoreSort;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;

function one(params: Params, key: string): string | undefined {
  const value = params[key];
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  return text ? text : undefined;
}

function whole(text: string | undefined, min: number, max: number): number | undefined {
  if (!text || !/^\d{1,4}$/.test(text)) return undefined;
  const value = Number(text);
  return value >= min && value <= max ? value : undefined;
}

/** Reads the search from the query string. Anything malformed is dropped rather than refused. */
export function readStoreSearch(params: Params): StoreSearch {
  const examKind = one(params, 'examKind');
  const sort = one(params, 'sort');
  const subject = one(params, 'subject');
  return {
    q: one(params, 'q')?.slice(0, 100),
    grade: whole(one(params, 'grade'), 1, 12),
    subject: subject && /^[a-z][a-z0-9_]{1,59}$/i.test(subject) ? subject.toLowerCase() : undefined,
    examKind: examKind && examKind in EXAM_KINDS ? (examKind as ExamKind) : undefined,
    year: whole(one(params, 'year'), 1990, 2100),
    term: whole(one(params, 'term'), 1, 3),
    sort: sort && sort in SORTS ? (sort as StoreSort) : 'Recommended',
    page: whole(one(params, 'page'), 1, 1000) ?? 1,
  };
}

/** Only the filters, for the API (no sort or page). */
export function filtersOf(search: StoreSearch): Record<string, string> {
  const filters: Record<string, string> = {};
  if (search.q) filters.q = search.q;
  if (search.grade !== undefined) filters.grade = String(search.grade);
  if (search.subject) filters.subject = search.subject;
  if (search.examKind) filters.examKind = search.examKind;
  if (search.year !== undefined) filters.year = String(search.year);
  if (search.term !== undefined) filters.term = String(search.term);
  return filters;
}

/** The address of a search, leaving out defaults so equal searches share one address. */
export function storeHref(search: StoreSearch, change: Partial<StoreSearch> = {}): string {
  const next = { ...search, page: 1, ...change };
  const query = new URLSearchParams(filtersOf(next));
  if (next.sort !== 'Recommended') query.set('sort', next.sort);
  if (next.page > 1) query.set('page', String(next.page));
  const text = query.toString();
  return text ? `/exams?${text}` : '/exams';
}

/** Whether any filter or words narrow the catalogue. */
export function isFiltered(search: StoreSearch): boolean {
  return Object.keys(filtersOf(search)).length > 0;
}

/** "Grade 9 Mathematics papers" style heading for a search, used as the page title. */
export function searchTitle(search: StoreSearch, subjectName?: string): string {
  const parts = [
    search.grade !== undefined ? `Grade ${search.grade}` : null,
    subjectName ?? search.subject ?? null,
    search.examKind ? EXAM_KINDS[search.examKind] : null,
    search.term !== undefined ? `Term ${search.term}` : null,
    search.year !== undefined ? String(search.year) : null,
  ].filter(Boolean);
  return parts.length > 0 ? `${parts.join(' ')} exam papers` : 'Exam papers';
}

/** schema.org Product data for a product page, so search engines can show its price. */
export function productStructuredData(page: StoreProductPage, url: string) {
  const p = page.product;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    description: page.description ?? `${p.title}: exam papers with marking schemes.`,
    url,
    sku: p.slug,
    category: 'Exam papers',
    brand: { '@type': 'Brand', name: 'Phronesis Homeschool' },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: p.currency,
      price: Number(p.priceNow).toFixed(2),
      availability: 'https://schema.org/InStock',
      ...(p.saleOn && p.saleEndsAt ? { priceValidUntil: p.saleEndsAt.slice(0, 10) } : {}),
    },
  };
}

/** JSON for a script tag: "<" is escaped so the data can never close the tag. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
