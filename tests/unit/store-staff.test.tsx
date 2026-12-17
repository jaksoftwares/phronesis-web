import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import {
  MarkingSchemeQueue,
  StoreDownloads,
  StoreReports,
  StoreSales,
} from '@/features/store/staff-operations';
import { StoreProductEditor, StoreProductsList } from '@/features/store/staff-products';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/store',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockClear();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:csv', revokeObjectURL: () => undefined })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const manager: Session = {
  user: { id: 's1', displayName: 'Achieng Odhiambo', email: 's1@phronesis.test' },
  roles: ['content_manager'],
  permissions: ['store.manage', 'store.marking_schemes'],
  surfaces: ['staff'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function as(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: manager }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const summary = {
  id: '01a26b32-0000-7000-8000-000000000001',
  slug: 'grade-8-maths-term-2',
  title: 'Grade 8 Mathematics Term 2',
  kind: 'Paper',
  papers: 1,
  price: 150,
  priceNow: 120,
  saleOn: true,
  status: 'Listed',
  isFeatured: true,
  isNew: false,
  listedAt: '2026-12-01T06:00:00Z',
};

const product = (over: Record<string, unknown> = {}) => ({
  id: summary.id,
  slug: summary.slug,
  title: summary.title,
  description: null,
  kind: 'Paper',
  papers: [
    { id: 'pa1', reference: 'R000123', title: 'Mathematics Paper 1', sellable: true, problems: [] },
  ],
  price: 150,
  salePrice: null,
  saleStartsAt: null,
  saleEndsAt: null,
  priceNow: 150,
  saleOn: false,
  previewPages: 2,
  downloadLimit: 5,
  linkMinutes: 15,
  markingSchemesIncluded: false,
  markingSchemePrice: null,
  status: 'Draft',
  isFeatured: false,
  isNew: false,
  listedAt: null,
  retiredAt: null,
  ...over,
});

describe('store products', () => {
  it('lists products with their price, sale and status', async () => {
    fakeApi({ '/api/v1/admin/store/products': () => json(200, [summary]) });
    const { container } = as(<StoreProductsList />);
    const link = await screen.findByRole('link', { name: 'Grade 8 Mathematics Term 2' });
    expect(link).toHaveAttribute('href', `/staff/store/${summary.id}`);
    expect(within(screen.getByRole('table')).getByText('In the store')).toBeInTheDocument();
    expect(screen.getByText('Featured')).toBeInTheDocument();
    expect(screen.getByText('Sale, from KES 150')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('creates a single-paper product from a found paper and shows field errors', async () => {
    let attempt = 0;
    const calls = fakeApi({
      '/api/v1/admin/store/papers': () =>
        json(200, [
          {
            id: 'pa1',
            reference: 'R000123',
            title: 'Mathematics Paper 1',
            type: 'PastPaper',
            exam: null,
            grades: [8],
            subjectCodes: ['MAT'],
            sellable: true,
            problems: [],
          },
          {
            id: 'pa2',
            reference: 'R000124',
            title: 'Mathematics Paper 2',
            type: 'PastPaper',
            exam: null,
            grades: [8],
            subjectCodes: ['MAT'],
            sellable: false,
            problems: ['Its rights evidence is missing.'],
          },
        ]),
      '/api/v1/admin/store/products': () => {
        attempt += 1;
        return attempt === 1
          ? problem(400, 'common.validation_failed', 'Check the form', {
              price: ['Give a price in whole shillings, from 1 to 100,000.'],
            })
          : json(200, product());
      },
    });
    as(<StoreProductEditor />);
    await userEvent.type(screen.getByLabelText(/^Title/), 'Grade 8 Mathematics Term 2');
    await userEvent.type(screen.getByLabelText(/Find papers/), 'maths');
    await userEvent.click(screen.getByRole('button', { name: 'Find' }));
    expect(await screen.findByText(/Its rights evidence is missing/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Choose Mathematics Paper 1' }));
    expect(
      within(screen.getByRole('list', { name: 'Chosen papers' })).getByText('Mathematics Paper 1')
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(
      await screen.findByText('Give a price in whole shillings, from 1 to 100,000.')
    ).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/^Price \(KES\)/), '150');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/staff/store/${summary.id}`));
    const sent = calls
      .filter((c) => c.path === '/api/v1/admin/store/products' && c.method === 'POST')
      .at(-1);
    expect(sent?.body).toMatchObject({
      title: 'Grade 8 Mathematics Term 2',
      kind: 'Paper',
      paperIds: ['pa1'],
      price: 150,
      downloadLimit: 5,
      linkMinutes: 15,
      previewPages: 2,
      markingSchemesIncluded: false,
      markingSchemePrice: null,
      slug: null,
    });
  });

  it('puts a draft in the store and warns about papers that cannot be sold', async () => {
    let current = product({
      papers: [
        {
          id: 'pa1',
          reference: 'R000123',
          title: 'Mathematics Paper 1',
          sellable: false,
          problems: ['It is not published.'],
        },
      ],
    });
    const calls = fakeApi({
      [`/api/v1/admin/store/products/${summary.id}`]: () => json(200, current),
      [`/api/v1/admin/store/products/${summary.id}/list`]: () => {
        current = product({ status: 'Listed', listedAt: '2026-12-14T06:00:00Z' });
        return json(200, current);
      },
    });
    as(<StoreProductEditor id={summary.id} />);
    expect(await screen.findByText("Some papers can't be sold yet")).toBeInTheDocument();
    expect(screen.getByText('Mathematics Paper 1: It is not published.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Put in the store' }));
    expect(await screen.findByText('The product is in the store.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Feature' })).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/list') && c.method === 'POST')).toBe(true);
  });
});

describe('store operations', () => {
  it('lists store sales', async () => {
    fakeApi({
      '/api/v1/admin/store/sales': () =>
        json(200, {
          data: [
            {
              id: 'o1',
              reference: 'PHX-10042',
              status: 'Paid',
              items: [
                {
                  type: 'StoreProduct',
                  code: 'g8',
                  description: 'Grade 8 set',
                  quantity: 1,
                  unitPrice: 400,
                  total: 400,
                  duration: null,
                },
              ],
              total: 400,
              currency: 'KES',
              payerId: 'b1',
              payerName: 'Wanjiru Kamau',
              forUserId: 'b1',
              forName: 'Wanjiru Kamau',
              issuedAt: '2026-12-10T06:00:00Z',
              dueAt: '2026-12-13T06:00:00Z',
              paidAt: '2026-12-10T08:00:00Z',
              closedAt: null,
              pay: null,
              amountPaid: 400,
              balance: 0,
              settlementNote: null,
              amountRefunded: 0,
            },
          ],
          meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
        }),
    });
    const { container } = as(<StoreSales />);
    expect(await screen.findByText('PHX-10042')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'PHX-10042' })).not.toBeInTheDocument();
    expect(screen.getByText('Grade 8 set')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('shows the downloads log and filters to openings that look wrong', async () => {
    const calls = fakeApi({
      '/api/v1/admin/store/downloads': () =>
        json(200, {
          data: [
            {
              id: 'd1',
              at: '2026-12-12T08:00:00Z',
              mode: 'Download',
              paperId: 'pa1',
              paperReference: 'R000123',
              paperTitle: 'Mathematics Paper 1',
              version: 1,
              userId: 'b1',
              name: 'Wanjiru Kamau',
              email: 'b1@example.co.ke',
              orderReference: 'PHX-10042',
              ipAddress: '198.51.100.2',
              concern: 'SharedLink',
            },
          ],
          meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
        }),
    });
    as(<StoreDownloads />);
    expect(await screen.findByText('Opened elsewhere')).toBeInTheDocument();
    expect(screen.getByText('198.51.100.2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /Only openings that look wrong/ }));
    await waitFor(() => expect(calls.at(-1)?.query.get('flagged')).toBe('true'));
  });

  it('approves a request and declines another with a reason', async () => {
    const pending = (id: string, name: string, over: Record<string, unknown> = {}) => ({
      id,
      paperId: 'pa1',
      paperReference: 'R000123',
      paperTitle: 'Mathematics Paper 1',
      status: 'UnderReview',
      role: 'learner',
      reason: 'Revision',
      requestedAt: '2026-12-10T08:00:00Z',
      reviewableFrom: '2026-12-11T08:00:00Z',
      approval: 'Reviewed',
      decidedAt: null,
      declineReason: null,
      price: null,
      orderId: null,
      orderReference: null,
      fulfilledAt: null,
      requesterId: `u-${id}`,
      requesterName: name,
      forLearnerName: null,
      ...over,
    });
    const calls = fakeApi({
      '/api/v1/admin/store/marking-scheme-requests': () =>
        json(200, {
          data: [
            pending('r1', 'Brian Otieno'),
            pending('r2', 'Kamau Mwangi'),
            pending('r3', 'Zawadi Njeri', { reviewableFrom: '2099-01-01T08:00:00Z' }),
          ],
          meta: { pagination: { page: 1, size: 20, totalItems: 3, totalPages: 1 } },
        }),
      '/api/v1/admin/store/marking-scheme-requests/r1/approve': () =>
        json(200, pending('r1', 'Brian Otieno', { status: 'Fulfilled' })),
      '/api/v1/admin/store/marking-scheme-requests/r2/decline': ({ body }) =>
        (body as { reason: string }).reason
          ? json(200, pending('r2', 'Kamau Mwangi', { status: 'Declined' }))
          : problem(400, 'common.validation_failed', 'Check the form', {
              reason: ['Say why you are declining.'],
            }),
    });
    const { container } = as(<MarkingSchemeQueue />);
    const approve = await screen.findByRole('button', {
      name: 'Approve the request from Brian Otieno for Mathematics Paper 1',
    });
    expect(
      screen.getByRole('button', {
        name: 'Approve the request from Zawadi Njeri for Mathematics Paper 1',
      })
    ).toBeDisabled();
    expect(screen.getByText(/Reviewable from/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(approve);
    expect(await screen.findByText('Released to Brian Otieno.')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Decline the request from Kamau Mwangi for Mathematics Paper 1',
      })
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));
    expect(await within(dialog).findByText('Say why you are declining.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Ask your teacher for it.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));
    expect(await screen.findByText('Declined. Kamau Mwangi is told why.')).toBeInTheDocument();
    expect(calls.filter((c) => c.path.endsWith('/decline')).at(-1)?.body).toEqual({
      reason: 'Ask your teacher for it.',
    });
  });

  it('reports sales and exports them as CSV', async () => {
    const calls = fakeApi({
      '/api/v1/admin/store/report': () =>
        json(200, {
          from: '2026-12-01',
          to: '2026-12-14',
          groupBy: 'Day',
          totals: {
            orders: 2,
            buyers: 2,
            copies: 3,
            revenue: 550,
            refunded: 0,
            previews: 2,
            conversionPercent: 150,
          },
          periods: [{ start: '2026-12-12', orders: 2, copies: 3, revenue: 550 }],
          papers: [
            {
              paperId: 'pa1',
              reference: 'R000123',
              title: 'Mathematics Paper 1',
              copies: 2,
              revenue: 350,
              previews: 2,
              conversionPercent: 100,
            },
          ],
          subjects: [{ key: 'MAT', name: 'Mathematics', orders: 2, copies: 3, revenue: 550 }],
          grades: [{ key: '8', name: 'Grade 8', orders: 2, copies: 3, revenue: 550 }],
          counties: [{ key: '47', name: 'Nairobi City', orders: 2, copies: 3, revenue: 550 }],
          markingSchemes: {
            requested: 3,
            fulfilled: 1,
            declined: 1,
            cancelled: 0,
            open: 1,
            bundled: 0,
            roleApproved: 1,
            reviewed: 2,
            revenue: 50,
            medianReviewHours: 5,
            medianFulfilmentHours: 30,
          },
        }),
      '/api/v1/admin/store/report/sales.csv': () =>
        new Response('Invoice\n', { status: 200, headers: { 'content-type': 'text/csv' } }),
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { container } = as(<StoreReports />);
    expect(within(await screen.findByLabelText('Totals')).getByText('KES 550')).toBeInTheDocument();
    expect(screen.getByText('Nairobi City')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('5 hours')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Export sales (CSV)' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(calls.some((c) => c.path === '/api/v1/admin/store/report/sales.csv')).toBe(true);
  });
});
