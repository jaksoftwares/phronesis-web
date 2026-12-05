import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { FeesCard } from '@/features/commerce/fees';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/plans',
}));

beforeEach(() => tokenStore.set('token'));

const finance: Session = {
  user: { id: 'f1', displayName: 'Wambui Njoroge', email: 'wambui@phronesis.co.ke' },
  roles: ['finance_admin'],
  permissions: ['plans.manage'],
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

const unpriced = {
  kind: 'TeacherOnboarding',
  name: 'Teacher onboarding fee',
  price: null,
  currency: 'KES',
  changedAt: null,
};

describe('one-off fees', () => {
  it('sets the onboarding fee, showing why a price is refused', async () => {
    let current: Record<string, unknown> = unpriced;
    const calls = fakeApi({
      '/api/v1/admin/fees': () => json(200, [current]),
      '/api/v1/admin/fees/TeacherOnboarding': ({ body }) => {
        const price = (body as { price: number }).price;
        if (price !== Math.trunc(price) || price < 1)
          return problem(400, 'common.validation_failed', 'Invalid', {
            price: ['Give a price in whole shillings, from 1 to 1,000,000.'],
          });
        current = { ...unpriced, price, changedAt: '2026-12-05T10:00:00Z' };
        return json(200, current);
      },
    });
    const { container } = withSession(<FeesCard />);

    expect(await screen.findByText('No price yet, so teachers can’t pay it.')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Set price' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Price/), '1500.5');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save price' }));
    expect(
      await within(dialog).findByText('Give a price in whole shillings, from 1 to 1,000,000.')
    ).toBeInTheDocument();

    await userEvent.clear(within(dialog).getByLabelText(/Price/));
    await userEvent.type(within(dialog).getByLabelText(/Price/), '1500');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save price' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.filter((c) => c.method === 'PUT').at(-1)?.body).toEqual({ price: 1500 });
    expect(await screen.findByText(/KES 1,500, set/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change price' })).toBeInTheDocument();
  });
});
