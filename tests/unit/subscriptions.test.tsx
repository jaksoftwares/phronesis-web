import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { SubscriptionsCard } from '@/features/commerce/subscriptions';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/users/u1',
}));

beforeEach(() => tokenStore.set('token'));

const finance: Session = {
  user: { id: 'f1', displayName: 'Wambui Njoroge', email: 'wambui@phronesis.co.ke' },
  roles: ['finance_admin'],
  permissions: ['subscriptions.manage', 'orders.view'],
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

const USER = '33333333-3333-4333-8333-333333333333';
const LIST = `/api/v1/admin/users/${USER}/subscriptions`;
const running = {
  id: '55555555-5555-4555-8555-555555555555',
  userId: USER,
  planId: 'p1',
  planCode: 'learner-month',
  planName: 'Monthly',
  orderId: '66666666-6666-4666-8666-666666666666',
  startsAt: '2026-12-01T09:00:00Z',
  endsAt: '2027-01-01T09:00:00Z',
  state: 'Running',
  reason: null,
  changedAt: null,
};

describe('subscriptions card', () => {
  it('lists plans with their state and order, and suspends one with a reason', async () => {
    let current: Record<string, unknown> = running;
    const calls = fakeApi({
      [LIST]: () => json(200, [current]),
      [`/api/v1/admin/subscriptions/${running.id}/suspend`]: ({ body }) => {
        current = {
          ...running,
          state: 'Suspended',
          reason: (body as { reason: string }).reason,
          changedAt: '2026-12-05T10:00:00Z',
        };
        return json(200, current);
      },
    });
    const { container } = withSession(<SubscriptionsCard userId={USER} name="Brian Otieno" />);

    expect(await screen.findByText('Monthly')).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Order' })).toHaveAttribute(
      'href',
      `/staff/orders/${running.orderId}`
    );
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Suspend' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    expect(within(dialog).getByText('Say why. The holder sees it.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Chargeback under review.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.find((c) => c.path.endsWith('/suspend'))?.body).toEqual({
      reason: 'Chargeback under review.',
    });
    expect(await screen.findByText(/Chargeback under review\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('shows why a change was refused', async () => {
    fakeApi({
      [LIST]: () => json(200, [running]),
      [`/api/v1/admin/subscriptions/${running.id}/cancel`]: () =>
        problem(409, 'commerce.subscription_state', 'This subscription has already ended.'),
    });
    withSession(<SubscriptionsCard userId={USER} name="Brian Otieno" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel plan' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Refunded.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel plan' }));
    expect(
      await within(dialog).findByText('This subscription has already ended.')
    ).toBeInTheDocument();
  });

  it('offers no changes on your own plans or on finished ones', async () => {
    fakeApi({
      '/api/v1/admin/users/f1/subscriptions': () => json(200, [{ ...running, userId: 'f1' }]),
      [LIST]: () => json(200, [{ ...running, state: 'Ended' }]),
    });
    const { unmount } = withSession(<SubscriptionsCard userId="f1" name="Wambui Njoroge" />);
    expect(
      await screen.findByText(/Another member of staff must make any change/)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();
    unmount();

    withSession(<SubscriptionsCard userId={USER} name="Brian Otieno" />);
    expect(await screen.findByText('Ended')).toBeInTheDocument();
    for (const name of ['Suspend', 'Resume', 'Cancel plan']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });
});
