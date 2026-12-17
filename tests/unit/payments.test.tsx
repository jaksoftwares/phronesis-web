import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { OrderDetail } from '@/features/commerce/orders';
import { PaymentsQueue } from '@/features/commerce/payments';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/payments',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

function finance(id = 'f1'): Session {
  return {
    user: { id, displayName: 'Wambui Njoroge', email: 'wambui@phronesis.co.ke' },
    roles: ['finance_admin'],
    permissions: ['orders.view', 'payments.confirm'],
    surfaces: ['staff', 'account'],
    pendingAgreements: [],
    profilesToComplete: [],
    mfa: { enabled: true, staffAccessNeedsSetUp: false },
  };
}

function withSession(ui: ReactNode, session = finance()) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const ORDER = '66666666-6666-4666-8666-666666666666';
const payment = {
  id: '77777777-7777-4777-8777-777777777777',
  orderId: ORDER,
  code: 'SKL4ABCD12',
  amount: 5000,
  phone: '+254712345678',
  paidAt: '2026-12-04T10:00:00Z',
  submittedAt: '2026-12-04T10:05:00Z',
  status: 'Submitted',
  proofName: null,
  checkBy: '2026-12-04T14:05:00Z',
  confirmedAmount: null,
  decidedAt: null,
  rejectionReason: null,
};
const order = {
  id: ORDER,
  reference: 'PHX-10001',
  status: 'AwaitingConfirmation',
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
  issuedAt: '2026-12-04T09:00:00Z',
  dueAt: '2026-12-07T09:00:00Z',
  paidAt: null,
  closedAt: null,
  pay: null,
  amountPaid: 0,
  balance: 8000,
  settlementNote: null,
};

describe('payments to check', () => {
  it('lists waiting payments with when each should be checked by, overdue ones flagged', async () => {
    const calls = fakeApi({
      '/api/v1/admin/payments': () =>
        json(200, {
          data: [
            {
              payment,
              reference: 'PHX-10001',
              payerId: 'g1',
              payerName: 'Mary Achieng',
              forUserId: 'l1',
              forName: 'Brian Otieno',
              orderTotal: 8000,
              balance: 8000,
              overdue: true,
            },
          ],
          meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
        }),
    });
    const { container } = withSession(<PaymentsQueue />);

    expect(await screen.findByRole('link', { name: 'PHX-10001' })).toHaveAttribute(
      'href',
      `/staff/orders/${ORDER}`
    );
    expect(screen.getByText('SKL4ABCD12')).toBeInTheDocument();
    expect(screen.getByText(/Overdue since/)).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Overdue')).toBeInTheDocument();
    expect(calls[0]?.query.get('status')).toBe('Submitted');
    await expectNoA11yViolations(container);
  });

  it('confirms a part payment, and needs a reason to accept it as full payment', async () => {
    let body: unknown = null;
    const calls = fakeApi({
      [`/api/v1/admin/orders/${ORDER}`]: () => json(200, order),
      [`/api/v1/admin/orders/${ORDER}/payments`]: () => json(200, [payment]),
      [`/api/v1/admin/payments/${payment.id}/confirm`]: (req) => {
        body = req.body;
        return (req.body as { differenceReason: string | null }).differenceReason === ''
          ? problem(400, 'validation.failed', 'Invalid', {
              differenceReason: ['Say why the difference is accepted.'],
            })
          : json(200, { ...order, status: 'AwaitingPayment', amountPaid: 5000, balance: 3000 });
      },
    });
    withSession(<OrderDetail id={ORDER} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/^Amount received/)).toHaveValue(5000);
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: /Accept as payment in full/ })
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
    expect(
      await within(dialog).findByText('Say why the difference is accepted.')
    ).toBeInTheDocument();

    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: /Accept as payment in full/ })
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(body).toEqual({ amount: 5000, differenceReason: null });
    expect(await screen.findByText(/KES 3,000 still to pay/)).toBeInTheDocument();
    expect(calls.filter((c) => c.path.endsWith('/confirm'))).toHaveLength(2);
  });

  it('rejects with a reason the payer sees', async () => {
    const calls = fakeApi({
      [`/api/v1/admin/orders/${ORDER}`]: () => json(200, order),
      [`/api/v1/admin/orders/${ORDER}/payments`]: () => json(200, [payment]),
      [`/api/v1/admin/payments/${payment.id}/reject`]: () =>
        json(200, { ...order, status: 'AwaitingPayment' }),
    });
    withSession(<OrderDetail id={ORDER} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject payment' }));
    expect(await within(dialog).findByText('Say why. The payer sees it.')).toBeInTheDocument();
    await userEvent.type(
      within(dialog).getByLabelText(/^Reason/),
      'The code isn’t on the statement.'
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject payment' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/reject'))?.body).toEqual({
        reason: 'The code isn’t on the statement.',
      })
    );
  });

  it('offers no decision on an order you are on', async () => {
    fakeApi({
      [`/api/v1/admin/orders/${ORDER}`]: () => json(200, order),
      [`/api/v1/admin/orders/${ORDER}/payments`]: () => json(200, [payment]),
    });
    withSession(<OrderDetail id={ORDER} />, finance('g1'));
    expect(await screen.findByText('SKL4ABCD12')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
  });
});
