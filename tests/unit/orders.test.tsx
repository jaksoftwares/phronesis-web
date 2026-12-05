import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { OrderDetail, OrdersList } from '@/features/commerce/orders';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/orders',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const finance: Session = {
  user: { id: 'f1', displayName: 'Wambui Njoroge', email: 'wambui@phronesis.co.ke' },
  roles: ['finance_admin'],
  permissions: ['orders.view'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: finance }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const order = {
  id: '66666666-6666-4666-8666-666666666666',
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
  issuedAt: '2026-12-05T09:00:00Z',
  dueAt: '2026-12-08T09:00:00Z',
  paidAt: null,
  closedAt: null,
  pay: { paybillNumber: '123456', account: 'PHX-10001', amount: 8000 },
  amountPaid: 0,
  balance: 8000,
  settlementNote: null,
};

const page = (data: unknown[]) =>
  json(200, {
    data,
    meta: { pagination: { page: 1, size: 20, totalItems: data.length, totalPages: 1 } },
  });

describe('orders', () => {
  it('lists orders with who paid, for whom, the amount and status, and searches by reference', async () => {
    const calls = fakeApi({ '/api/v1/admin/orders': () => page([order]) });
    const { container } = withSession(<OrdersList />);

    expect(await screen.findByRole('link', { name: 'PHX-10001' })).toHaveAttribute(
      'href',
      `/staff/orders/${order.id}`
    );
    expect(screen.getByText('For Brian Otieno')).toBeInTheDocument();
    expect(screen.getByText('KES 8,000')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Awaiting payment')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.type(screen.getByLabelText('Invoice reference, name or email'), 'phx-10001');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(calls.at(-1)?.query.get('search')).toBe('phx-10001'));
  });

  it('shows one order with how it is paid, and downloads the invoice', async () => {
    const createObjectURL = vi.fn(() => 'blob:invoice');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const calls = fakeApi({
      [`/api/v1/admin/orders/${order.id}`]: () => json(200, order),
      [`/api/v1/admin/orders/${order.id}/payments`]: () => json(200, []),
      [`/api/v1/admin/orders/${order.id}/invoice`]: () =>
        new Response(new Blob(['%PDF-1.7']), {
          status: 200,
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': 'attachment; filename="Phronesis invoice PHX-10001.pdf"',
          },
        }),
    });
    const { container } = withSession(<OrderDetail id={order.id} />);

    expect(await screen.findByRole('heading', { name: 'Invoice PHX-10001' })).toBeInTheDocument();
    expect(screen.getByText('Paybill 123456, account PHX-10001')).toBeInTheDocument();
    expect(screen.getByText(/1 month/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Download invoice' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(calls.some((c) => c.path.endsWith('/invoice'))).toBe(true);
    click.mockRestore();
  });

  it('lists the payments reported, and opens the proof', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:proof'), revokeObjectURL: vi.fn() })
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const payment = {
      id: '77777777-7777-4777-8777-777777777777',
      orderId: order.id,
      code: 'SKL4ABCD12',
      amount: 8000,
      phone: '+254712345678',
      paidAt: '2026-12-05T10:00:00Z',
      submittedAt: '2026-12-05T10:05:00Z',
      status: 'Submitted',
      proofName: 'mpesa.png',
      checkBy: '2026-12-05T14:05:00Z',
      confirmedAmount: null,
      decidedAt: null,
      rejectionReason: null,
    };
    const calls = fakeApi({
      [`/api/v1/admin/orders/${order.id}`]: () =>
        json(200, { ...order, status: 'AwaitingConfirmation', pay: null }),
      [`/api/v1/admin/orders/${order.id}/payments`]: () => json(200, [payment]),
      [`/api/v1/admin/payments/${payment.id}/proof`]: () =>
        new Response(new Blob(['png']), { status: 200, headers: { 'content-type': 'image/png' } }),
    });
    const { container } = withSession(<OrderDetail id={order.id} />);

    expect(await screen.findByText('SKL4ABCD12')).toBeInTheDocument();
    expect(screen.getByText('Payment to check')).toBeInTheDocument();
    expect(screen.getByText('To check')).toBeInTheDocument();
    expect(screen.getByText(/KES 8,000 from \+254712345678/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Open proof' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(calls.some((c) => c.path.endsWith('/proof'))).toBe(true);
    click.mockRestore();
  });
});
