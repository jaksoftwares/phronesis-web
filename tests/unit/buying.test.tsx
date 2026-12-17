import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { PlanCatalogue } from '@/features/commerce/buy';
import { MyOrder, MyOrders } from '@/features/commerce/my-orders';
import { MySubscriptions } from '@/features/commerce/my-subscriptions';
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
  usePathname: () => '/plans',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const person = (id: string, roles: string[]): Session => ({
  user: {
    id,
    displayName: id === 'g1' ? 'Mary Achieng' : 'Brian Otieno',
    email: `${id}@example.co.ke`,
  },
  roles,
  permissions: [],
  surfaces: ['account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
});

function as(session: Session, ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const learner = person('l1', ['learner']);
const guardian = person('g1', ['guardian']);

const month = {
  id: 'p1',
  code: 'learner-month',
  audience: 'Learner',
  name: 'Monthly',
  description: 'Everything for a month.',
  price: 8000,
  currency: 'KES',
  duration: 'P1M',
  entitlements: [{ key: 'content.premium', quantity: null, grades: null }],
};
const licence = { ...month, id: 'p2', code: 'teacher-year', audience: 'Teacher', name: 'Licence' };

const linked = (learnerId: string, name: string) => ({
  linkId: `k-${learnerId}`,
  learnerId,
  name,
  status: 'Active',
  grade: 7,
  admissionNumber: 'PH26-000001',
  relationship: 'Mother',
  isPrimaryPayer: true,
  isMinor: true,
  visibility: 'Full',
  invitedEmail: null,
  expiresAt: null,
});

const order = {
  id: 'o1',
  reference: 'PHX-10001',
  status: 'AwaitingPayment',
  items: [
    {
      type: 'Plan',
      code: 'learner-month',
      description: 'Monthly',
      quantity: 1,
      unitPrice: 8000,
      total: 8000,
      duration: 'P1M',
    },
  ],
  total: 8000,
  currency: 'KES',
  payerId: 'g1',
  payerName: 'Mary Achieng',
  forUserId: 'l1',
  forName: 'Brian Otieno',
  issuedAt: '2026-12-07T06:00:00Z',
  dueAt: '2026-12-10T06:00:00Z',
  paidAt: null,
  closedAt: null,
  pay: { paybillNumber: '123456', account: 'PHX-10001', amount: 8000 },
  amountPaid: 0,
  balance: 8000,
  settlementNote: null,
  amountRefunded: 0,
};

const payment = {
  id: 'pay1',
  orderId: 'o1',
  code: 'SKL4ABCD12',
  amount: 8000,
  phone: '+254712345678',
  paidAt: '2026-12-07T07:00:00Z',
  submittedAt: '2026-12-07T07:05:00Z',
  status: 'Submitted',
  proofName: null,
  checkBy: '2026-12-07T11:05:00Z',
  confirmedAmount: null,
  decidedAt: null,
  rejectionReason: null,
};

describe('choosing a plan', () => {
  it('shows a learner the plans for learners, and opens the invoice for the one chosen', async () => {
    const calls = fakeApi({
      '/api/v1/plans': () => json(200, [month, licence]),
      '/api/v1/me/orders': () => json(200, order),
      '/api/v1/legal': () =>
        json(200, [
          {
            kind: 'Refunds',
            version: 1,
            title: 'Refund policy',
            changeSummary: null,
            publishedAt: '2026-12-01T08:00:00Z',
          },
        ]),
    });
    const { container } = as(learner, <PlanCatalogue />);

    expect(await screen.findByRole('heading', { name: 'Monthly' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Licence' })).not.toBeInTheDocument();
    expect(screen.getByText('Premium learning resources')).toBeInTheDocument();
    expect(screen.getByText('KES 8,000')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Choose Monthly' }));
    expect(await screen.findByRole('link', { name: /refund policy/ })).toHaveAttribute(
      'href',
      '/legal/refunds'
    );
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Get the invoice' })
    );

    await waitFor(() => expect(push).toHaveBeenCalledWith('/account/orders/o1'));
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      planId: 'p1',
      forLearnerId: null,
    });
  });

  it('lets a guardian choose which linked learner it is for', async () => {
    const calls = fakeApi({
      '/api/v1/plans': () => json(200, [month]),
      '/api/v1/me/linked-learners': () =>
        json(200, [linked('lp1', 'Brian Otieno'), linked('lp2', 'Akinyi Otieno')]),
      '/api/v1/me/orders': () => json(200, order),
    });
    as(guardian, <PlanCatalogue />);

    await userEvent.click(await screen.findByRole('button', { name: 'Choose Monthly' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('radio', { name: 'Yourself' })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Akinyi Otieno' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Get the invoice' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        planId: 'p1',
        forLearnerId: 'lp2',
      })
    );
  });

  it('says why a purchase is refused, and tells others who plans are for', async () => {
    fakeApi({
      '/api/v1/plans': () => json(200, [month]),
      '/api/v1/me/orders': () =>
        problem(
          409,
          'commerce.paybill_not_set',
          "Payments aren't set up yet. Please try again later."
        ),
    });
    const { unmount } = as(learner, <PlanCatalogue />);
    await userEvent.click(await screen.findByRole('button', { name: 'Choose Monthly' }));
    await userEvent.click(screen.getByRole('button', { name: 'Get the invoice' }));
    expect(await screen.findByText(/Payments aren't set up yet/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    unmount();

    fakeApi({ '/api/v1/plans': () => json(200, [month]) });
    as(guardian, <PlanCatalogue />);
    expect(await screen.findByText(/Plans are for learners/)).toBeInTheDocument();
  });
});

describe('paying an invoice', () => {
  it('gives the Paybill steps and reports the M-PESA payment', async () => {
    const append = vi.spyOn(FormData.prototype, 'append');
    const calls = fakeApi({
      '/api/v1/me/orders/o1': () => json(200, order),
      '/api/v1/me/orders/o1/payments': ({ method }) =>
        method === 'POST' ? json(200, payment) : json(200, []),
    });
    const { container } = as(guardian, <MyOrder id="o1" />);

    expect(await screen.findByRole('heading', { name: 'Invoice PHX-10001' })).toBeInTheDocument();
    expect(screen.getByText('123456')).toBeInTheDocument();
    expect(screen.getAllByText('PHX-10001').length).toBeGreaterThan(0);
    expect(screen.getByText('For')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Report payment' }));
    expect(screen.getByText(/Enter the M-PESA code/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/M-PESA code/), 'skl4 abcd12');
    await userEvent.type(screen.getByLabelText(/Phone number you paid from/), '0712345678');
    await userEvent.click(screen.getByRole('button', { name: 'Report payment' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    expect(append).toHaveBeenCalledWith('code', 'SKL4ABCD12');
    expect(append).toHaveBeenCalledWith('amount', '8000');
    expect(append).toHaveBeenCalledWith('phone', '0712345678');
    expect(append.mock.calls.find(([k]) => k === 'paidAt')?.[1]).toMatch(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:00\+03:00$/
    );
    expect(await screen.findByText(/Payment reported/)).toBeInTheDocument();
  });

  it('shows the field the API rejects', async () => {
    fakeApi({
      '/api/v1/me/orders/o1': () => json(200, order),
      '/api/v1/me/orders/o1/payments': ({ method }) =>
        method === 'POST'
          ? problem(
              409,
              'commerce.code_already_used',
              'This M-PESA code has already been reported for a payment.'
            )
          : json(200, []),
    });
    as(guardian, <MyOrder id="o1" />);

    await userEvent.type(await screen.findByLabelText(/M-PESA code/), 'SKL4ABCD12');
    await userEvent.type(screen.getByLabelText(/Phone number you paid from/), '0712345678');
    await userEvent.click(screen.getByRole('button', { name: 'Report payment' }));

    expect(await screen.findByText(/already been reported/)).toBeInTheDocument();
  });

  it('says a payment is being checked, and why one was not accepted', async () => {
    fakeApi({
      '/api/v1/me/orders/o1': () =>
        json(200, { ...order, status: 'AwaitingConfirmation', pay: null }),
      '/api/v1/me/orders/o1/payments': () => json(200, [payment]),
    });
    const { unmount } = as(guardian, <MyOrder id="o1" />);
    expect(await screen.findByText("We're checking your payment")).toBeInTheDocument();
    expect(screen.getByText('Being checked')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Report another payment' })).toBeInTheDocument();
    unmount();

    fakeApi({
      '/api/v1/me/orders/o1': () => json(200, order),
      '/api/v1/me/orders/o1/payments': () =>
        json(200, [
          { ...payment, status: 'Rejected', rejectionReason: "The code isn't on the statement." },
        ]),
    });
    as(guardian, <MyOrder id="o1" />);
    expect(await screen.findByText("Your payment SKL4ABCD12 wasn't accepted")).toBeInTheDocument();
    expect(screen.getByText("Why: The code isn't on the statement.")).toBeInTheDocument();
  });

  it('offers the receipt once paid, and cancels an unpaid order', async () => {
    fakeApi({
      '/api/v1/me/orders/o1': () =>
        json(200, {
          ...order,
          status: 'Paid',
          pay: null,
          paidAt: '2026-12-07T09:00:00Z',
          amountPaid: 8000,
          balance: 0,
        }),
      '/api/v1/me/orders/o1/payments': () =>
        json(200, [{ ...payment, status: 'Confirmed', confirmedAmount: 8000 }]),
    });
    const { unmount } = as(guardian, <MyOrder id="o1" />);
    expect(await screen.findByRole('button', { name: 'Download receipt' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: "I've paid" })).not.toBeInTheDocument();
    unmount();

    const calls = fakeApi({
      '/api/v1/me/orders/o1': () => json(200, order),
      '/api/v1/me/orders/o1/payments': () => json(200, []),
      '/api/v1/me/orders/o1/cancel': () => json(200, { ...order, status: 'Cancelled', pay: null }),
    });
    as(guardian, <MyOrder id="o1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel this order' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel order' }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/cancel'))).toBe(true));
  });
});

describe('order history and subscriptions', () => {
  it('lists orders with whom each is for', async () => {
    fakeApi({ '/api/v1/me/orders': () => json(200, [order]) });
    const { container } = as(guardian, <MyOrders />);

    expect(await screen.findByRole('link', { name: /PHX-10001/ })).toHaveAttribute(
      'href',
      '/account/orders/o1'
    );
    expect(screen.getByText(/For Brian Otieno/)).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('points to plans when there are no orders', async () => {
    fakeApi({
      '/api/v1/me/orders': () => json(200, []),
      '/api/v1/features': () => json(200, ['plans', 'exam-store']),
    });
    as(learner, <MyOrders />);
    expect(await screen.findByRole('link', { name: 'See plans' })).toHaveAttribute(
      'href',
      '/plans'
    );
  });

  it('points to the exam papers store when only the store is open', async () => {
    fakeApi({
      '/api/v1/me/orders': () => json(200, []),
      '/api/v1/features': () => json(200, ['exam-store']),
    });
    as(learner, <MyOrders />);
    expect(await screen.findByRole('link', { name: 'Browse exam papers' })).toHaveAttribute(
      'href',
      '/exams'
    );
  });

  it("shows a guardian the learner's subscription they paid for", async () => {
    fakeApi({
      '/api/v1/me/subscriptions': () =>
        json(200, [
          {
            id: 's1',
            userId: 'l1',
            planId: 'p1',
            planCode: 'learner-month',
            planName: 'Monthly',
            orderId: 'o1',
            startsAt: '2026-12-07T09:00:00Z',
            endsAt: '2027-01-07T09:00:00Z',
            state: 'Suspended',
            reason: 'Chargeback under review.',
            changedAt: '2026-12-08T09:00:00Z',
            holderName: 'Brian Otieno',
          },
        ]),
    });
    const { container } = as(guardian, <MySubscriptions />);

    expect(await screen.findByText('For Brian Otieno')).toBeInTheDocument();
    expect(screen.getByText('Suspended')).toBeInTheDocument();
    expect(screen.getByText('Reason: Chargeback under review.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the order' })).toHaveAttribute(
      'href',
      '/account/orders/o1'
    );
    await expectNoA11yViolations(container);
  });
});
