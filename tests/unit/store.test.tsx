import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreCatalogue } from '@/features/store/store-catalogue';
import { StoreProduct } from '@/features/store/store-product';
import {
  productStructuredData,
  readStoreSearch,
  scriptJson,
  searchTitle,
  storeHref,
  type StoreFacetCounts,
  type StoreListing,
  type StorePage,
  type StoreProductPage,
} from '@/features/store/store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, withApi } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/exams',
}));

beforeEach(() => {
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:preview', revokeObjectURL: () => undefined })
  );
});
afterEach(() => vi.unstubAllGlobals());

function listing(over: Partial<StoreListing> = {}): StoreListing {
  return {
    id: 'p1',
    slug: 'grade-9-mathematics-mock-2024',
    title: 'Grade 9 Mathematics Mock 2024',
    kind: 'Paper',
    grades: [9],
    subjects: [{ code: 'agriculture_and_nutrition', name: 'Mathematics' }],
    examKinds: ['Mock'],
    years: [2024],
    papers: 1,
    currency: 'KES',
    price: 150,
    priceNow: 150,
    saleOn: false,
    saleEndsAt: null,
    isFeatured: false,
    isNew: false,
    ...over,
  };
}

function page(data: StoreListing[], totalPages = 1, current = 1): StorePage {
  return {
    data,
    meta: {
      pagination: { page: current, size: 24, totalItems: data.length, totalPages },
    },
  };
}

const facets: StoreFacetCounts = {
  grades: [
    { value: '8', count: 2 },
    { value: '9', count: 5 },
  ],
  subjects: [{ code: 'agriculture_and_nutrition', name: 'Mathematics', count: 4 }],
  examKinds: [{ value: 'Mock', count: 3 }],
  years: [{ value: '2024', count: 5 }],
  terms: [{ value: '2', count: 1 }],
};

describe('the store search address', () => {
  it('keeps valid filters and drops anything malformed', () => {
    expect(
      readStoreSearch({
        q: '  algebra ',
        grade: '9',
        subject: 'Agriculture_and_nutrition',
        examKind: 'Mock',
        year: '2024',
        term: '2',
        sort: 'Popular',
        page: '3',
      })
    ).toEqual({
      q: 'algebra',
      grade: 9,
      subject: 'agriculture_and_nutrition',
      examKind: 'Mock',
      year: 2024,
      term: 2,
      sort: 'Popular',
      page: 3,
    });
    expect(
      readStoreSearch({
        grade: '99',
        subject: 'x y',
        examKind: 'Bogus',
        year: 'last',
        term: '4',
        sort: 'cheapest',
        page: '0',
      })
    ).toEqual({ sort: 'Recommended', page: 1 });
  });

  it('gives equal searches one address, leaving out defaults and resetting the page', () => {
    const search = readStoreSearch({ grade: '9', sort: 'Newest', page: '4' });
    expect(storeHref(search)).toBe('/exams?grade=9&sort=Newest');
    expect(storeHref(search, { page: 5 })).toBe('/exams?grade=9&sort=Newest&page=5');
    expect(storeHref(readStoreSearch({}))).toBe('/exams');
  });

  it('names a search by its filters', () => {
    expect(
      searchTitle(
        readStoreSearch({ grade: '9', subject: 'agriculture_and_nutrition', term: '2' }),
        'Mathematics'
      )
    ).toBe('Grade 9 Mathematics Term 2 exam papers');
    expect(searchTitle(readStoreSearch({}))).toBe('Exam papers');
  });
});

describe('the store catalogue', () => {
  it('lists products with prices and offers each filter with how many it would show', async () => {
    const search = readStoreSearch({ grade: '9' });
    const { container } = render(
      <StoreCatalogue
        search={search}
        facets={facets}
        page={page([
          listing(),
          listing({
            id: 'p2',
            slug: 'grade-9-full-set',
            title: 'Grade 9 Full Set',
            kind: 'FullSet',
            papers: 12,
            price: 1200,
            priceNow: 900,
            saleOn: true,
            isFeatured: true,
          }),
        ])}
      />
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Grade 9 exam papers');
    expect(screen.getByRole('link', { name: 'Grade 9 Mathematics Mock 2024' })).toHaveAttribute(
      'href',
      '/exams/grade-9-mathematics-mock-2024'
    );
    const sale = screen.getByRole('link', { name: 'Grade 9 Full Set' }).closest('li')!;
    expect(within(sale).getByText('KES 900')).toBeInTheDocument();
    expect(within(sale).getByText('KES 1,200')).toBeInTheDocument();
    expect(within(sale).getByText('On sale')).toBeInTheDocument();
    expect(within(sale).getByText(/^12 papers/)).toBeInTheDocument();

    const grade = screen.getByRole('combobox', { name: 'Grade' });
    expect(grade).toHaveValue('9');
    expect(within(grade).getByRole('option', { name: 'Grade 8 (2)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Mathematics (4)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Mock (3)' })).toBeInTheDocument();
    expect(screen.getByRole('search')).toHaveAttribute('action', '/exams');
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/exams');
    await expectNoA11yViolations(container);
  });

  it('keeps a chosen filter that no longer matches anything, and says nothing matches', () => {
    render(
      <StoreCatalogue search={readStoreSearch({ year: '2019' })} facets={facets} page={page([])} />
    );
    expect(screen.getByRole('option', { name: '2019 (0)' })).toBeInTheDocument();
    expect(screen.getByText('No papers match')).toBeInTheDocument();
  });

  it('pages through results with links', () => {
    render(
      <StoreCatalogue
        search={readStoreSearch({ sort: 'Popular', page: '2' })}
        facets={facets}
        page={page([listing()], 3, 2)}
      />
    );
    expect(screen.getByRole('link', { name: 'Previous page' })).toHaveAttribute(
      'href',
      '/exams?sort=Popular'
    );
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute(
      'href',
      '/exams?sort=Popular&page=3'
    );
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  });

  it('says so when the store could not be loaded', () => {
    render(<StoreCatalogue search={readStoreSearch({})} facets={null} page={null} />);
    expect(screen.getByText("The store couldn't be loaded")).toBeInTheDocument();
  });
});

const productPage: StoreProductPage = {
  product: listing({ saleOn: true, priceNow: 120, saleEndsAt: '2026-12-31T21:00:00Z' }),
  description: 'Mock exam </script><b>with</b> marking scheme.',
  previewPages: 2,
  markingSchemesIncluded: false,
  markingSchemePrice: null,
  papers: [
    {
      id: 'r1',
      reference: 'R000123',
      title: 'Mathematics Paper 1',
      type: 'Exam',
      grades: [9],
      subjects: [{ code: 'agriculture_and_nutrition', name: 'Mathematics' }],
      pages: 12,
      hasMarkingScheme: true,
      exam: {
        kind: 'Mock',
        year: 2024,
        term: 2,
        paperNumber: 1,
        durationMinutes: 150,
        totalMarks: 100,
        source: 'Kiambu Zone',
      },
    },
  ],
};

describe('a store product page', () => {
  it('describes each paper and opens its free preview', async () => {
    const calls = fakeApi({
      '/api/v1/store/products/grade-9-mathematics-mock-2024/papers/r1/preview-link': () =>
        json(200, {
          url: '/api/v1/files/resources/tok',
          expiresAt: '2026-12-12T10:05:00Z',
          mode: 'Preview',
          pages: 2,
          format: 'Pdf',
        }),
      '/api/v1/files/resources/tok': () =>
        new Response(new Blob(['%PDF-1.7']), { headers: { 'content-type': 'application/pdf' } }),
    });
    const { container } = withApi(
      <StoreProduct
        page={productPage}
        url="https://phronesis.test/exams/x"
        nonce="n1"
        published={new Set()}
      />
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Grade 9 Mathematics Mock 2024'
    );
    expect(
      screen.getByText(
        'Mock · Term 2 2024 · Paper 1 · 2 hours 30 minutes · 100 marks · Kiambu Zone'
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/Has a marking scheme/)).toBeInTheDocument();
    expect(
      screen.getByText('Marking schemes on request, once you have the paper.')
    ).toBeInTheDocument();
    expect(screen.getByText('KES 120')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: /Preview the first 2 pages/ }));
    expect(await screen.findByTitle('Preview of Mathematics Paper 1')).toHaveAttribute(
      'src',
      'blob:preview'
    );
    expect(calls.map((c) => c.path)).toContain(
      '/api/v1/store/products/grade-9-mathematics-mock-2024/papers/r1/preview-link'
    );
  });

  it('gives search engines the price as structured data that cannot break out of its tag', () => {
    const data = productStructuredData(productPage, 'https://phronesis.test/exams/x');
    expect(data.offers).toMatchObject({
      '@type': 'Offer',
      priceCurrency: 'KES',
      price: '120.00',
      priceValidUntil: '2026-12-31',
    });
    const text = scriptJson(data);
    expect(text).not.toContain('</script>');
    expect(JSON.parse(text)).toEqual(data);

    const { container } = withApi(
      <StoreProduct
        page={productPage}
        url="https://phronesis.test/exams/x"
        nonce="n1"
        published={new Set()}
      />
    );
    const script = container.querySelector('script[type="application/ld+json"]')!;
    expect(script).toHaveAttribute('nonce', 'n1');
    expect(JSON.parse(script.textContent!)).toMatchObject({
      '@type': 'Product',
      sku: 'grade-9-mathematics-mock-2024',
    });
  });
});
