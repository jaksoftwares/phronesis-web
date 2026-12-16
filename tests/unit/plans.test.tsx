import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { durationLabel } from '@/features/commerce/plan-labels';
import { PlanEditor, PlansList } from '@/features/commerce/plans';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/plans',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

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

const reference = {
  counties: [],
  levels: [],
  grades: [
    { number: 7, name: 'Grade 7', levelCode: 'jss', subjects: [] },
    { number: 8, name: 'Grade 8', levelCode: 'jss', subjects: [] },
  ],
};

const month = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'learner-month',
  audience: 'Learner',
  name: 'Monthly',
  description: 'Every premium resource for a month.',
  price: 8000,
  currency: 'KES',
  duration: 'P1M',
  entitlements: [
    { key: 'content.premium', quantity: null, grades: null },
    { key: 'class.session_credits', quantity: 4, grades: null },
  ],
  sortOrder: 2,
  status: 'Draft',
  offeredAt: null,
  withdrawnAt: null,
};

describe('plans', () => {
  it('reads lengths in words', () => {
    expect(durationLabel('PT1H')).toBe('1 hour');
    expect(durationLabel('P3M')).toBe('3 months');
    expect(durationLabel('P1Y')).toBe('1 year');
  });

  it('lists plans with price, length, grants and status', async () => {
    fakeApi({ '/api/v1/admin/plans': () => json(200, [month]) });
    const { container } = withSession(<PlansList />);

    expect(await screen.findByRole('link', { name: 'Monthly' })).toHaveAttribute(
      'href',
      `/staff/plans/${month.id}`
    );
    expect(screen.getByText('KES 8,000')).toBeInTheDocument();
    expect(screen.getByText('1 month')).toBeInTheDocument();
    expect(screen.getByText('Live session credits: 4')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('sets up a learner plan as a draft, with credits and a grade scope', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/plans': () =>
        json(200, { ...month, id: '22222222-2222-4222-8222-222222222222' }),
    });
    const { container } = withSession(<PlanEditor />);

    await userEvent.type(screen.getByLabelText(/^Code/), 'learner-week');
    await userEvent.type(screen.getByLabelText(/^Name/), 'Weekly');
    await userEvent.type(screen.getByLabelText(/^Price/), '2000');
    await userEvent.clear(screen.getByLabelText(/^Length/));
    await userEvent.type(screen.getByLabelText(/^Length/), '1');
    await userEvent.click(screen.getByRole('combobox', { name: /Unit/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Weeks' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Premium learning resources/ }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Grade 8' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Live session credits/ }));
    await userEvent.type(screen.getByLabelText(/^How many/), '2');
    expect(screen.queryByRole('checkbox', { name: /Teacher Arena licence/ })).toBeNull();
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/staff/plans/22222222-2222-4222-8222-222222222222')
    );
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      code: 'learner-week',
      audience: 'Learner',
      name: 'Weekly',
      description: null,
      price: 2000,
      duration: 'P1W',
      entitlements: [
        { key: 'content.premium', quantity: null, grades: [8] },
        { key: 'class.session_credits', quantity: 2, grades: null },
      ],
      sortOrder: 0,
    });
  });

  it('shows the API’s field errors', async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/plans': () =>
        problem(400, 'validation.failed', 'One or more fields are invalid.', {
          price: ['Give a price in whole shillings, from 1 to 1,000,000.'],
        }),
    });
    withSession(<PlanEditor />);
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(
      await screen.findByText('Give a price in whole shillings, from 1 to 1,000,000.')
    ).toBeInTheDocument();
  });

  it('puts a draft on sale after confirming, and a withdrawn plan is read-only', async () => {
    let current = month;
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      [`/api/v1/admin/plans/${month.id}`]: () => json(200, current),
      [`/api/v1/admin/plans/${month.id}/offer`]: () => {
        current = { ...month, status: 'OnSale', offeredAt: '2026-12-05T09:00:00Z' } as never;
        return json(200, current);
      },
      '/api/v1/admin/plans': () => json(200, [current]),
    });
    const { unmount } = withSession(<PlanEditor id={month.id} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Put on sale' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Put on sale' })
    );
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/offer'))).toBe(true));
    expect(await screen.findByText(/Changes apply to new purchases only/)).toBeInTheDocument();
    unmount();

    current = { ...month, status: 'Withdrawn' } as never;
    withSession(<PlanEditor id={month.id} />);
    expect(await screen.findByText(/It can.t be bought or changed/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });
});
