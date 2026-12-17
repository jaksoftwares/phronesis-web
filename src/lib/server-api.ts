import 'server-only';
import { headers } from 'next/headers';
import { cache } from 'react';
import type { components } from '@/lib/api/schema';
import { apiOrigin } from '@/lib/config';
import { internalApiOrigin, visitorHeaders } from '@/lib/visitor';
import type {
  StoreFacetCounts,
  StorePage,
  StoreProductPage,
  StoreSitemapEntry,
} from '@/features/store/store';

export type LegalDocument = components['schemas']['LegalDocumentResponse'];
export type OrganisationContact = components['schemas']['OrganisationContact'];

/**
 * Public, anonymous reads made by server components while rendering a page. Anything person-specific
 * is fetched in the browser with the in-memory token instead; nothing here carries credentials.
 * Not cached by Next.js unless `rememberFor` (seconds) is given: a withdrawn module or a newly published legal version must show at once
 * (a time-based cache serves one stale answer after expiry). The API answers these in milliseconds.
 */
/** The visitor whose page is being rendered; none outside a request (a build, or a test). */
async function currentVisitor(): Promise<Record<string, string>> {
  try {
    return visitorHeaders(await headers());
  } catch {
    return {};
  }
}

const API_TIMEOUT_MS = 5000;

async function getPublic<T>(path: string, rememberFor?: number): Promise<T | null> {
  // A remembered answer is shared by everyone, so it is not asked for in one visitor's name.
  const visitor = rememberFor ? {} : await currentVisitor();
  try {
    const response = await fetch(`${internalApiOrigin(apiOrigin())}/api/v1${path}`, {
      ...(rememberFor ? { next: { revalidate: rememberFor } } : { cache: 'no-store' as const }),
      headers: { Accept: 'application/json', ...visitor },
      // A busy API must not hold the page: after this the content counts as unavailable. (A fetch with a
      // signal is not de-duplicated by Next.js; releasedFeatures, asked several times a page, is cached below.)
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    // API unreachable: the page treats the content as unavailable rather than failing to render.
    return null;
  }
}

/**
 * Keys of the released modules; none if the API is down, so everything unreleased stays hidden.
 * Asked once per page render however many parts of the page need it.
 */
export const releasedFeatures = cache(
  async (): Promise<string[]> => (await getPublic<string[]>('/features')) ?? []
);

/** Whether a module is released. Unreleased (or unknown, if the API is down) means hidden. */
export async function isFeatureEnabled(key: string): Promise<boolean> {
  return (await releasedFeatures()).includes(key);
}

/** The organisation's name and contact details, as staff set them in the console. */
export function organisationContact(): Promise<OrganisationContact | null> {
  return getPublic<OrganisationContact>('/organisation');
}

/** The legal documents published so far, without their text. */
export function publishedLegalDocuments(): Promise<
  components['schemas']['LegalDocumentSummary'][] | null
> {
  return getPublic('/legal');
}

/** The current version of a legal document, or null if none has been published. */
export function currentLegalDocument(slug: string): Promise<LegalDocument | null> {
  return getPublic<LegalDocument>(`/legal/${slug}`);
}

/** One published version (current or older), or null if there is no such version. */
export function legalDocumentVersion(slug: string, version: number): Promise<LegalDocument | null> {
  return getPublic<LegalDocument>(`/legal/${slug}/versions/${version}`);
}

/** Grades, their levels and the subjects each offers. */
export function referenceData(): Promise<components['schemas']['ReferenceDataResponse'] | null> {
  return getPublic('/reference');
}

/** A subject as taught in a grade, or null if there is no such subject. */
export function subjectOutline(
  grade: number,
  code: string
): Promise<components['schemas']['SubjectOutline'] | null> {
  return getPublic(`/curriculum/grades/${grade}/subjects/${encodeURIComponent(code)}`);
}

/**
 * Whether a subject has a topic list. For the sitemap, which asks about every subject at once, so the
 * answers are remembered for an hour.
 */
export async function subjectHasTopics(grade: number, code: string): Promise<boolean> {
  const outline = await getPublic<components['schemas']['SubjectOutline']>(
    `/curriculum/grades/${grade}/subjects/${encodeURIComponent(code)}`,
    3600
  );
  return (outline?.isOffered && outline.strands.some((s) => !s.isArchived)) ?? false;
}

/** A few published library resources matching the filters. */
export function librarySamples(
  filters: Record<string, string>
): Promise<components['schemas']['LibrarySearchResult'] | null> {
  return getPublic(`/library/search?${new URLSearchParams({ ...filters, size: '6' }).toString()}`);
}

/** The plans on sale, in comparison order. */
export function offeredPlans(): Promise<components['schemas']['OfferedPlan'][] | null> {
  return getPublic('/plans');
}

/** Listed store products matching the filters, sorted and paged. */
export function storeProducts(query: Record<string, string>): Promise<StorePage | null> {
  return getPublic<StorePage>(`/store/products?${new URLSearchParams(query).toString()}`);
}

/** How many listed products each filter value would show, given the other filters. */
export function storeFacets(filters: Record<string, string>): Promise<StoreFacetCounts | null> {
  return getPublic<StoreFacetCounts>(`/store/facets?${new URLSearchParams(filters).toString()}`);
}

/** A listed product's page, or null if there is no such listed product. */
export function storeProduct(slug: string): Promise<StoreProductPage | null> {
  return getPublic<StoreProductPage>(`/store/products/${encodeURIComponent(slug)}`);
}

/** Every listed product's address and when it last changed. */
export function storeSitemap(): Promise<StoreSitemapEntry[] | null> {
  return getPublic<StoreSitemapEntry[]>('/store/sitemap');
}
