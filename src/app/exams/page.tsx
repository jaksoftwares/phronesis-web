import type { Metadata } from 'next';
import { cache } from 'react';
import { StoreCatalogue, catalogueQuery } from '@/features/store/store-catalogue';
import { StoreShell } from '@/features/store/store-shell';
import {
  filtersOf,
  isFiltered,
  readStoreSearch,
  searchTitle,
  storeHref,
} from '@/features/store/store';
import { siteOrigin } from '@/lib/config';
import { storeFacets, storeProducts } from '@/lib/server-api';

// One facet count per request, shared by the metadata and the page (keyed by the filters' JSON).
const facetsFor = cache((filters: string) =>
  storeFacets(JSON.parse(filters) as Record<string, string>)
);

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const search = readStoreSearch(await searchParams);
  const facets = search.subject ? await facetsFor(JSON.stringify(filtersOf(search))) : null;
  const subject = facets?.subjects.find((s) => s.code === search.subject)?.name;
  // Words and later pages are not offered to search engines; filtered listings are, at one address each.
  const indexable = !search.q && search.page === 1 && search.sort === 'Recommended';
  return {
    title: searchTitle(search, subject),
    description:
      'Kenyan CBC exam papers with marking schemes: past papers, mocks and end-of-term exams for Grades 7–12. Preview before you buy.',
    alternates: { canonical: `${siteOrigin()}${storeHref(search)}` },
    robots: indexable ? undefined : { index: false, follow: true },
    ...(isFiltered(search) ? {} : { openGraph: { title: 'Exam papers', type: 'website' } }),
  };
}

export default async function ExamsPage({ searchParams }: Props) {
  const search = readStoreSearch(await searchParams);
  const [page, facets] = await Promise.all([
    storeProducts(catalogueQuery(search)),
    facetsFor(JSON.stringify(filtersOf(search))),
  ]);
  return (
    <StoreShell>
      <StoreCatalogue search={search} page={page} facets={facets} />
    </StoreShell>
  );
}
