import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { RefundsCard } from '@/features/commerce/refunds';
import { ApiProvider } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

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
  permissions: ['orders.view', 'refunds.record'],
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

const order: components['schemas']['OrderView'] = {
  id: '66666666-6666-4666-8666-666666666666',
  reference: 'PHX-10001',
  status: 'Paid',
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
  paidAt: '2026-12-05T10:00:00Z',
  closedAt: null,
  pay: null,
  amountPaid: 8000,
  balance: 0,
  settlementNote: null,
  amountRefunded: 0,
};

const LIST = `/api/v1/admin/orders/${order.id}/refunds`;

describe('refunds', () => {
  it('records a refund that ends access, showing what the API refuses', async () => {
    let recorded: unknown[] = [];
    const onRecorded = vi.fn();
    const calls = fakeApi({
      [LIST]: ({ method, body }) => {
        if (method === 'GET') return json(200, recorded);
        const b = body as { amount: number; code: string };
        if (b.amount > 8000)
          return problem(400, 'common.validation_failed', 'Invalid', {
            amount: ['At most KES 8,000 can be refunded on this order.'],
          });
        recorded = [
          {
            id: 'r1',
            orderId: order.id,
            amount: b.amount,
            reason: 'Bought by mistake.',
            code: 'SKL5REF001',
            refundedAt: '2026-12-05T12:00:00Z',
            endedAccess: true,
            recordedAt: '2026-12-05T12:05:00Z',
          },
        ];
        return json(200, { ...order, amountRefunded: b.amount });
      },
    });
    const { container } = withSession(<RefundsCard order={order} onRecorded={onRecorded} />);

    expect(await screen.findByText('No refunds.')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Record a refund' }));
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText(/Amount/);
    expect(amount).toHaveValue(8000);
    await userEvent.clear(amount);
    await userEvent.type(amount, '9000');
    await userEvent.type(within(dialog).getByLabelText(/M-PESA code/), 'skl5ref001');
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Bought by mistake.');
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: /Also end what this order bought/ })
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record refund' }));
    expect(
      await within(dialog).findByText('At most KES 8,000 can be refunded on this order.')
    ).toBeInTheDocument();

    await userEvent.clear(amount);
    await userEvent.type(amount, '8000');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record refund' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.filter((c) => c.method === 'POST').at(-1)?.body).toMatchObject({
      amount: 8000,
      code: 'skl5ref001',
      reason: 'Bought by mistake.',
      endAccess: true,
    });
    expect(onRecorded).toHaveBeenCalled();
    expect(await screen.findByText('SKL5REF001')).toBeInTheDocument();
    expect(screen.getByText('What the order bought was ended.')).toBeInTheDocument();
  });

  it('offers no refund on the order you paid for', async () => {
    fakeApi({ [LIST]: () => json(200, []) });
    withSession(<RefundsCard order={{ ...order, payerId: 'f1' }} onRecorded={vi.fn()} />);
    expect(await screen.findByText('No refunds.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record a refund' })).not.toBeInTheDocument();
  });
});
