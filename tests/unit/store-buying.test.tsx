import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { MyOrder } from '@/features/commerce/my-orders';
import { StoreCart } from '@/features/store/cart';
import { AddToCart } from '@/features/store/add-to-cart';
import { MyPurchases, MySchemeRequests } from '@/features/store/purchases';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider, type SessionState } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/account/cart',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockClear();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:paper', revokeObjectURL: () => undefined })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const person = (id: string, roles: string[]): Session => ({
  user: { id, displayName: 'Wanjiru Kamau', email: `${id}@example.co.ke` },
  roles,
  permissions: [],
  surfaces: ['account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
});

function as(state: SessionState, ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={state}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const buyer: SessionState = { status: 'authenticated', session: person('b1', ['buyer']) };
const guardian: SessionState = { status: 'authenticated', session: person('g1', ['guardian']) };

const line = (over: Record<string, unknown> = {}) => ({
  productId: 'pr1',
  slug: 'grade-8-maths-term-2',
  title: 'Grade 8 Mathematics Term 2',
  kind: 'Paper',
  papers: 1,
  price: 150,
  priceNow: 150,
  saleOn: false,
  available: true,
  addedAt: '2026-12-12T08:00:00Z',
  ...over,
});

const cart = (over: Record<string, unknown> = {}) => ({
  lines: [
    line(),
    line({
      productId: 'pr2',
      slug: 'grade-8-set',
      title: 'Grade 8 set',
      kind: 'SubjectBundle',
      papers: 3,
      price: 400,
      priceNow: 350,
      saleOn: true,
    }),
  ],
  overlaps: [],
  total: 500,
  currency: 'KES',
  hasBuyerDetails: true,
  canCheckOut: true,
  ...over,
});

const details = (over: Record<string, unknown> = {}) => ({
  name: 'Wanjiru Kamau',
  email: 'b1@example.co.ke',
  phoneNumber: '+254712345678',
  countyCode: 47,
  saved: true,
  ...over,
});

const reference = {
  counties: [
    { code: 1, name: 'Mombasa' },
    { code: 47, name: 'Nairobi City' },
  ],
  grades: [],
};

describe('adding to the cart', () => {
  it('asks someone signed out to sign in and come back', () => {
    as(
      { status: 'anonymous', session: null },
      <AddToCart productId="pr1" slug="grade-8-maths" title="Maths" />
    );
    expect(screen.getByRole('link', { name: 'Sign in to buy' })).toHaveAttribute(
      'href',
      '/login?next=%2Fexams%2Fgrade-8-maths'
    );
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register?as=buyer'
    );
  });

  it('adds the product for someone signed in and offers the cart', async () => {
    const calls = fakeApi({ '/api/v1/me/cart/items': () => json(200, cart()) });
    as(buyer, <AddToCart productId="pr1" slug="grade-8-maths" title="Maths" />);
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart: Maths' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Added to your cart.');
    expect(screen.getByRole('link', { name: 'Go to your cart' })).toHaveAttribute(
      'href',
      '/account/cart'
    );
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ productIds: ['pr1'] });
  });
});

describe('the cart', () => {
  it('lists what is in it with sale prices and checks out to the invoice', async () => {
    const calls = fakeApi({
      '/api/v1/me/cart': () => json(200, cart()),
      '/api/v1/me/buyer-details': () => json(200, details()),
      '/api/v1/me/cart/checkout': () => json(200, { id: 'o9' }),
    });
    const { container } = as(buyer, <StoreCart />);
    const items = await screen.findByRole('list');
    expect(within(items).getByRole('link', { name: 'Grade 8 set' })).toHaveAttribute(
      'href',
      '/exams/grade-8-set'
    );
    expect(within(items).getByText('Subject bundle · 3 papers')).toBeInTheDocument();
    expect(within(items).getByText(/Was/)).toBeInTheDocument();
    expect(
      screen.getByText(/Wanjiru Kamau · b1@example.co.ke · \+254712345678/)
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Check out and get the invoice' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/account/orders/o9'));
    expect(calls.find((c) => c.path === '/api/v1/me/cart/checkout')?.body).toEqual({
      forLearnerId: null,
    });
  });

  it('asks a first-time buyer for a phone and county before checking out', async () => {
    let saved = details({ phoneNumber: null, countyCode: null, saved: false });
    const calls = fakeApi({
      '/api/v1/me/cart': () => json(200, cart({ hasBuyerDetails: false, canCheckOut: false })),
      '/api/v1/me/buyer-details': ({ method }) => {
        if (method === 'PUT') saved = details();
        return json(200, saved);
      },
      '/api/v1/reference': () => json(200, reference),
    });
    as(buyer, <StoreCart />);
    const checkout = await screen.findByRole('button', { name: 'Check out and get the invoice' });
    expect(checkout).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/Phone number/), '0712345678');
    await userEvent.click(screen.getByRole('button', { name: 'Save your details' }));
    expect(await screen.findByText('Choose your county.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: 'Nairobi City' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save your details' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
        phoneNumber: '0712345678',
        countyCode: 47,
      })
    );
    expect(await screen.findByRole('button', { name: 'Change your details' })).toBeInTheDocument();
  });

  it('warns about a paper in the cart twice, and lets the buyer remove an item', async () => {
    let current = cart({
      overlaps: [{ paperId: 'x1', products: ['pr1', 'pr2'] }],
      canCheckOut: false,
    });
    const calls = fakeApi({
      '/api/v1/me/cart': () => json(200, current),
      '/api/v1/me/buyer-details': () => json(200, details()),
      '/api/v1/me/cart/items/pr1': () => {
        current = cart({ lines: [cart().lines[1]], total: 350 });
        return json(200, current);
      },
    });
    as(buyer, <StoreCart />);
    expect(await screen.findByText('Some papers are in your cart twice')).toBeInTheDocument();
    expect(
      screen.getByText(/One paper is in Grade 8 Mathematics Term 2 and Grade 8 set/)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check out and get the invoice' })).toBeDisabled();

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Grade 8 Mathematics Term 2' })
    );
    await waitFor(() =>
      expect(screen.queryByText('Some papers are in your cart twice')).not.toBeInTheDocument()
    );
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
    expect(screen.getByRole('button', { name: 'Check out and get the invoice' })).toBeEnabled();
  });

  it('lets a guardian buy for a linked learner', async () => {
    const calls = fakeApi({
      '/api/v1/me/cart': () => json(200, cart()),
      '/api/v1/me/buyer-details': () => json(200, details()),
      '/api/v1/me/linked-learners': () =>
        json(200, [{ linkId: 'k1', learnerId: 'lp1', name: 'Brian Otieno', status: 'Active' }]),
      '/api/v1/me/cart/checkout': () => json(200, { id: 'o9' }),
    });
    as(guardian, <StoreCart />);
    await userEvent.click(await screen.findByRole('radio', { name: /Brian Otieno/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Check out and get the invoice' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path === '/api/v1/me/cart/checkout')?.body).toEqual({
        forLearnerId: 'lp1',
      })
    );
  });

  it('sends an empty cart to the store', async () => {
    fakeApi({
      '/api/v1/me/cart': () => json(200, cart({ lines: [], total: 0 })),
      '/api/v1/me/buyer-details': () => json(200, details()),
    });
    as(buyer, <StoreCart />);
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse exam papers' })).toHaveAttribute(
      'href',
      '/exams'
    );
  });
});

const purchase = (over: Record<string, unknown> = {}) => ({
  paperId: 'pa1',
  reference: 'R000123',
  title: 'Grade 8 Mathematics Paper 1',
  exam: {
    kind: 'EndOfTerm',
    year: 2026,
    term: 2,
    paperNumber: 1,
    durationMinutes: 150,
    totalMarks: 100,
    source: null,
  },
  grades: [8],
  subjects: [{ code: 'MAT', name: 'Mathematics' }],
  pages: 4,
  hasMarkingScheme: true,
  product: 'Grade 8 Mathematics Term 2',
  orderReference: 'PHX-10042',
  heldSince: '2026-12-10T08:00:00Z',
  downloadLimit: 5,
  downloadsUsed: 2,
  downloadsLeft: 3,
  available: true,
  ...over,
});

const request = (over: Record<string, unknown> = {}) => ({
  id: 'rq1',
  paperId: 'pa1',
  paperReference: 'R000123',
  paperTitle: 'Grade 8 Mathematics Paper 1',
  status: 'UnderReview',
  role: 'buyer',
  reason: null,
  requestedAt: '2026-12-11T08:00:00Z',
  reviewableFrom: '2030-01-01T08:00:00Z',
  approval: 'Reviewed',
  decidedAt: null,
  declineReason: null,
  price: null,
  orderId: null,
  orderReference: null,
  fulfilledAt: null,
  requesterId: 'b1',
  requesterName: 'Wanjiru Kamau',
  forLearnerName: null,
  ...over,
});

describe('my papers', () => {
  it('shows each paper with its downloads left, and downloads a personal copy', async () => {
    const calls = fakeApi({
      '/api/v1/me/purchases': () =>
        json(200, [
          purchase(),
          purchase({
            paperId: 'pa2',
            title: 'Being revised',
            exam: null,
            available: false,
            hasMarkingScheme: false,
          }),
        ]),
      '/api/v1/me/marking-scheme-requests': () => json(200, []),
      '/api/v1/me/purchases/pa1/link': () =>
        json(200, {
          url: '/api/v1/files/purchases/tok',
          expiresAt: '2026-12-12T09:00:00Z',
          mode: 'Download',
          pages: null,
        }),
      '/api/v1/files/purchases/tok': () => new Response(new Blob(['%PDF']), { status: 200 }),
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { container } = as(buyer, <MyPurchases />);
    expect(await screen.findByText('Grade 8 Mathematics Paper 1')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 downloads left')).toBeInTheDocument();
    expect(
      screen.getByText(/End of term · Term 2 2026 · Paper 1 · Grade 8 · Mathematics/)
    ).toBeInTheDocument();
    expect(screen.getByText('Being revised: back soon')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(
      screen.getByRole('button', { name: 'Download Grade 8 Mathematics Paper 1' })
    );
    await waitFor(() => expect(click).toHaveBeenCalled());
    const link = calls.find((c) => c.path === '/api/v1/me/purchases/pa1/link');
    expect(link?.query.get('mode')).toBe('Download');
    expect(calls.some((c) => c.path === '/api/v1/files/purchases/tok')).toBe(true);
  });

  it('stops downloads at the limit but still allows viewing', async () => {
    fakeApi({
      '/api/v1/me/purchases': () => json(200, [purchase({ downloadsUsed: 5, downloadsLeft: 0 })]),
      '/api/v1/me/marking-scheme-requests': () => json(200, []),
    });
    as(buyer, <MyPurchases />);
    expect(
      await screen.findByText('No downloads left. You can still view it here.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Download Grade 8 Mathematics Paper 1' })
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'View Grade 8 Mathematics Paper 1' })).toBeEnabled();
  });

  it('asks for a marking scheme and shows where the request stands', async () => {
    let requests: unknown[] = [];
    const calls = fakeApi({
      '/api/v1/me/purchases': () => json(200, [purchase()]),
      '/api/v1/me/marking-scheme-requests': ({ method }) => {
        if (method === 'POST') {
          requests = [request()];
          return json(200, requests[0]);
        }
        return json(200, requests);
      },
    });
    as(buyer, <MyPurchases />);
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Ask for the marking scheme for Grade 8 Mathematics Paper 1',
      })
    );
    await userEvent.type(
      screen.getByLabelText(/Why you need it/),
      'Marking my daughter’s practice'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Send the request' }));
    expect(
      await screen.findByText('Request sent. We review it and email you.')
    ).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      paperId: 'pa1',
      forLearnerId: null,
      reason: 'Marking my daughter’s practice',
    });
    expect(await screen.findByText('Being reviewed')).toBeInTheDocument();
  });

  it('shows a refusal from the API in the request dialog', async () => {
    fakeApi({
      '/api/v1/me/purchases': () => json(200, [purchase()]),
      '/api/v1/me/marking-scheme-requests': ({ method }) =>
        method === 'POST'
          ? problem(409, 'store.scheme_already_held', 'You already have this marking scheme.')
          : json(200, []),
    });
    as(buyer, <MyPurchases />);
    await userEvent.click(
      await screen.findByRole('button', { name: /Ask for the marking scheme/ })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Send the request' }));
    expect(await screen.findByText('You already have this marking scheme.')).toBeInTheDocument();
  });
});

describe('marking-scheme requests', () => {
  it('explains each request and lets the buyer withdraw an open one or pay for an approved one', async () => {
    let list = [
      request(),
      request({
        id: 'rq2',
        paperTitle: 'Science Paper 2',
        status: 'AwaitingPayment',
        price: 50,
        orderId: 'o7',
        orderReference: 'PHX-10050',
        requestedAt: '2026-12-10T08:00:00Z',
      }),
      request({
        id: 'rq3',
        paperTitle: 'English Paper 1',
        status: 'Declined',
        declineReason: 'Ask your teacher for it.',
        requestedAt: '2026-12-09T08:00:00Z',
      }),
    ];
    const calls = fakeApi({
      '/api/v1/me/marking-scheme-requests': () => json(200, list),
      '/api/v1/me/marking-scheme-requests/rq1/cancel': () => {
        list = list.map((r) => (r.id === 'rq1' ? { ...r, status: 'Cancelled' } : r));
        return json(200, list[0]);
      },
    });
    const { container } = as(buyer, <MySchemeRequests />);
    expect(await screen.findByText(/Reviewed from/)).toBeInTheDocument();
    expect(screen.getByText(/Approved\. Pay KES 50/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay the invoice' })).toHaveAttribute(
      'href',
      '/account/orders/o7'
    );
    expect(screen.getByText('Declined: Ask your teacher for it.')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(
      screen.getByRole('button', { name: 'Withdraw the request for Grade 8 Mathematics Paper 1' })
    );
    expect(await screen.findByText('Withdrawn')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/api/v1/me/marking-scheme-requests/rq1/cancel')).toBe(
      true
    );
  });
});

describe('a paid store order', () => {
  it('points to My papers rather than subscriptions', async () => {
    fakeApi({
      '/api/v1/me/orders/o9': () =>
        json(200, {
          id: 'o9',
          reference: 'PHX-10042',
          status: 'Paid',
          items: [
            {
              type: 'StoreProduct',
              code: 'grade-8',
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
        }),
      '/api/v1/me/orders/o9/payments': () => json(200, []),
    });
    as(buyer, <MyOrder id="o9" />);
    expect(await screen.findByText(/Your papers are ready in/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My papers' })).toHaveAttribute(
      'href',
      '/account/purchases'
    );
  });
});
