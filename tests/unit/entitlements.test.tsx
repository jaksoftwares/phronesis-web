import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { EntitlementsCard } from '@/features/commerce/entitlements';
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
afterEach(() => vi.unstubAllGlobals());

const finance: Session = {
  user: { id: 'f1', displayName: 'Wambui Njoroge', email: 'wambui@phronesis.co.ke' },
  roles: ['finance_admin'],
  permissions: ['entitlements.manage', 'plans.manage'],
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
const LIST = `/api/v1/admin/users/${USER}/entitlements`;
const reference = {
  counties: [],
  levels: [],
  grades: [
    { number: 7, name: 'Grade 7', levelCode: 'jss', subjects: [] },
    { number: 8, name: 'Grade 8', levelCode: 'jss', subjects: [] },
  ],
};

const premium = {
  id: '44444444-4444-4444-8444-444444444444',
  key: 'content.premium',
  quantity: null,
  used: 0,
  remaining: null,
  grades: [7],
  startsAt: '2026-12-01T09:00:00Z',
  endsAt: null,
  source: 'Manual',
  reason: 'Scholarship',
  state: 'Active',
  revokedAt: null,
  revokedReason: null,
};
const credits = {
  ...premium,
  id: '55555555-5555-4555-8555-555555555555',
  key: 'class.session_credits',
  quantity: 4,
  used: 1,
  remaining: 3,
  grades: null,
  endsAt: '2027-01-01T09:00:00Z',
  source: 'Subscription',
  reason: null,
  state: 'Revoked',
  revokedAt: '2026-12-04T09:00:00Z',
  revokedReason: 'Refunded',
};

describe('entitlements card', () => {
  it('lists what someone holds and held, with where it came from', async () => {
    fakeApi({ [LIST]: () => json(200, [premium, credits]) });
    const { container } = withSession(<EntitlementsCard userId={USER} name="Achieng" />);

    expect(await screen.findByText('Premium learning resources (Grades 7)')).toBeInTheDocument();
    expect(screen.getByText('Granted by staff: Scholarship')).toBeInTheDocument();
    expect(screen.getByText(/3 of 4 left/)).toBeInTheDocument();
    expect(screen.getByText('From a subscription')).toBeInTheDocument();
    expect(screen.getByText(/: Refunded$/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Revoke' })).toHaveLength(1);
    await expectNoA11yViolations(container);
  });

  it('grants credits with a reason and shows the API’s field errors', async () => {
    let fail = true;
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      [LIST]: (req) =>
        req.method === 'POST' && fail
          ? problem(400, 'validation.failed', 'One or more fields are invalid.', {
              reason: ['Say why you’re granting it.'],
            })
          : json(200, req.method === 'POST' ? credits : []),
    });
    withSession(<EntitlementsCard userId={USER} name="Achieng" />);
    expect(await screen.findByText('Achieng holds nothing yet.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Grant access' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('combobox', { name: /What/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Live session credits' }));
    await userEvent.type(within(dialog).getByLabelText(/^How many/), '2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Grant' }));
    expect(await within(dialog).findByText('Say why you’re granting it.')).toBeInTheDocument();

    fail = false;
    await userEvent.type(within(dialog).getByLabelText(/^Reason/), 'Make-up sessions');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Grant' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.filter((c) => c.method === 'POST').at(-1)?.body).toEqual({
      key: 'class.session_credits',
      quantity: 2,
      grades: null,
      startsAt: null,
      endsAt: null,
      reason: 'Make-up sessions',
    });
  });

  it('revokes with a reason after confirming', async () => {
    const calls = fakeApi({
      [LIST]: () => json(200, [premium]),
      [`/api/v1/admin/entitlements/${premium.id}/revoke`]: () =>
        json(200, { ...premium, state: 'Revoked' }),
    });
    withSession(<EntitlementsCard userId={USER} name="Achieng" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    expect(await within(dialog).findByText('Say why you’re revoking it.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/^Reason/), 'Granted to the wrong learner');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));

    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/revoke'))).toBe(true));
    expect(calls.find((c) => c.path.endsWith('/revoke'))?.body).toEqual({
      reason: 'Granted to the wrong learner',
    });
  });
});
