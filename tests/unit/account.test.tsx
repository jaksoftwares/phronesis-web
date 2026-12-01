import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgreementsCard } from '@/features/identity/agreements-card';
import { DevicesCard } from '@/features/identity/devices-card';
import { EmailChangeLink } from '@/features/identity/email-change-link';
import { EmailCard, NameField } from '@/features/identity/profile-cards';
import { isActive } from '@/lib/navigation';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, problem, withApi } from './fake-api';

let searchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => '/account',
}));

beforeEach(() => {
  searchParams = new URLSearchParams();
  tokenStore.clear();
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

const me = (displayName = 'Achieng Odhiambo') => ({
  user: { id: '1', displayName, email: 'achieng@example.co.ke' },
  roles: ['learner'],
  permissions: [],
  surfaces: ['learn', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
});

describe('name', () => {
  it('saves a new name and reloads the session', async () => {
    const calls = fakeApi({
      '/api/v1/me/profile': () =>
        json(200, { id: '1', displayName: 'Achieng W. Odhiambo', email: 'a@b.ke' }),
      '/api/v1/auth/me': () => json(200, me('Achieng W. Odhiambo')),
    });
    withApi(<NameField name="Achieng Odhiambo" />);

    await userEvent.click(screen.getByRole('button', { name: 'Change name' }));
    const field = screen.getByLabelText(/^Name/);
    await userEvent.clear(field);
    await userEvent.type(field, 'Achieng W. Odhiambo');
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }));

    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/auth/me')).toBe(true));
    expect(calls.find((c) => c.path === '/api/v1/me/profile')).toMatchObject({
      method: 'PATCH',
      body: { displayName: 'Achieng W. Odhiambo' },
    });
  });

  it('will not save an empty name', async () => {
    const calls = fakeApi({});
    withApi(<NameField name="Achieng Odhiambo" />);

    await userEvent.click(screen.getByRole('button', { name: 'Change name' }));
    await userEvent.clear(screen.getByLabelText(/^Name/));
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }));

    expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});

describe('email address', () => {
  it('sends a link to the new address and keeps the current one until it is used', async () => {
    const calls = fakeApi({
      '/api/v1/me/email': () => json(202, { email: 'achieng@new.example' }),
    });
    const { container } = withApi(<EmailCard email="achieng@example.co.ke" />);

    await userEvent.click(screen.getByRole('button', { name: 'Change email address' }));
    await expectNoA11yViolations(container);
    await userEvent.type(screen.getByLabelText(/New email address/), 'achieng@new.example');
    await userEvent.type(screen.getByLabelText(/Current password/), 'my long password');
    await userEvent.click(screen.getByRole('button', { name: 'Send confirmation link' }));

    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('We sent a link to achieng@new.example');
    expect(notice).toHaveTextContent('your account keeps using achieng@example.co.ke');
    expect(calls.find((c) => c.path === '/api/v1/me/email')?.body).toEqual({
      newEmail: 'achieng@new.example',
      currentPassword: 'my long password',
    });
  });

  it('shows a wrong password on the field', async () => {
    fakeApi({
      '/api/v1/me/email': () =>
        problem(400, 'common.validation_failed', 'One or more fields are invalid.', {
          currentPassword: ['Your current password is incorrect.'],
        }),
    });
    withApi(<EmailCard email="achieng@example.co.ke" />);

    await userEvent.click(screen.getByRole('button', { name: 'Change email address' }));
    await userEvent.type(screen.getByLabelText(/New email address/), 'achieng@new.example');
    await userEvent.type(screen.getByLabelText(/Current password/), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Send confirmation link' }));

    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();
  });
});

describe('devices', () => {
  const devices = [
    {
      id: 'this',
      device: 'Chrome on Windows',
      ipAddress: '41.90.1.2',
      startedAt: '2026-11-20T08:00:00Z',
      lastActiveAt: '2026-11-21T08:00:00Z',
      current: true,
      twoStepVerified: false,
    },
    {
      id: 'phone',
      device: 'Chrome on Android',
      ipAddress: null,
      startedAt: '2026-11-18T08:00:00Z',
      lastActiveAt: '2026-11-19T13:00:00Z',
      current: false,
      twoStepVerified: false,
    },
  ];

  it('lists devices with this one marked, and signs another out', async () => {
    let list = devices;
    const calls = fakeApi({
      '/api/v1/me/sessions': () => json(200, list),
      '/api/v1/me/sessions/phone': () => {
        list = devices.slice(0, 1);
        return json(204);
      },
    });
    const { container } = withApi(<DevicesCard />);

    const items = within(
      await screen.findByRole('list', { name: 'Signed-in devices' })
    ).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Chrome on Windows');
    expect(items[0]).toHaveTextContent('This device');
    expect(items[0]).toHaveTextContent('Active now · 41.90.1.2');
    expect(within(items[0]!).queryByRole('button')).not.toBeInTheDocument();
    expect(items[1]).toHaveTextContent('Last active Thu 19 Nov 2026, 4:00 pm EAT');
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Sign out Chrome on Android' }));

    expect(await screen.findByText('Chrome on Android has been signed out.')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/me/sessions/phone')?.method).toBe('DELETE');
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
  });

  it('asks before signing out every other device', async () => {
    const calls = fakeApi({
      '/api/v1/me/sessions': () => json(200, devices),
      '/api/v1/me/sessions/end-others': () => json(200, { ended: 1 }),
    });
    withApi(<DevicesCard />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Sign out all other devices' })
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('1 other device will need your password');
    expect(calls.some((c) => c.path === '/api/v1/me/sessions/end-others')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Sign them out' }));

    expect(await screen.findByText('1 other device has been signed out.')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/me/sessions/end-others')?.method).toBe('POST');
  });
});

describe('agreements', () => {
  it('lists what was accepted, with a link to read each version', async () => {
    fakeApi({
      '/api/v1/me/agreements': () =>
        json(200, [
          {
            kind: 'Terms',
            version: 1,
            title: 'Terms of use',
            acceptedAt: '2026-11-10T08:00:00Z',
            isCurrent: false,
          },
          {
            kind: 'Privacy',
            version: 1,
            title: 'Privacy notice',
            acceptedAt: '2026-11-10T08:00:00Z',
            isCurrent: true,
          },
        ]),
    });
    const { container } = withApi(<AgreementsCard />);

    const items = within(
      await screen.findByRole('list', { name: 'Accepted agreements' })
    ).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Terms of use, version 1');
    expect(items[0]).toHaveTextContent('Replaced by a newer version');
    expect(items[1]).toHaveTextContent('Current version');
    expect(within(items[0]!).getByRole('link')).toHaveAttribute('href', '/legal/terms?version=1');
    expect(within(items[0]!).getByRole('link')).toHaveAccessibleName(
      'Read version 1 of the terms of use'
    );
    await expectNoA11yViolations(container);
  });

  it('explains an empty list', async () => {
    fakeApi({ '/api/v1/me/agreements': () => json(200, []) });
    withApi(<AgreementsCard />);

    expect(await screen.findByText('Nothing accepted yet')).toBeInTheDocument();
  });
});

describe('email links', () => {
  it('confirms a new address from the link', async () => {
    searchParams = new URLSearchParams({ token: 'tok' });
    const calls = fakeApi({
      '/api/v1/auth/email/confirm': () => json(200, { email: 'achieng@new.example' }),
    });
    withApi(<EmailChangeLink action="confirm" />);

    expect(await screen.findByText(/Your account now uses/)).toHaveTextContent(
      'Your account now uses achieng@new.example'
    );
    expect(calls.find((c) => c.path === '/api/v1/auth/email/confirm')?.body).toEqual({
      token: 'tok',
    });
  });

  it('says plainly when a confirm link has expired', async () => {
    searchParams = new URLSearchParams({ token: 'old' });
    fakeApi({
      '/api/v1/auth/email/confirm': () =>
        problem(422, 'identity.verification_link_invalid', 'This link has expired.'),
    });
    withApi(<EmailChangeLink action="confirm" />);

    expect(
      await screen.findByText(/Your account still uses its previous address/)
    ).toBeInTheDocument();
  });

  it('undoes a change and asks for a new password', async () => {
    searchParams = new URLSearchParams({ token: 'undo' });
    fakeApi({ '/api/v1/auth/email/undo': () => json(200, { email: 'achieng@example.co.ke' }) });
    withApi(<EmailChangeLink action="undo" />);

    expect(await screen.findByText(/Your account is back on/)).toHaveTextContent(
      'everyone has been signed out'
    );
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
  });
});

describe('navigation', () => {
  it('marks an overview link active only on its own page when exact', () => {
    expect(isActive('/account', '/account/security', true)).toBe(false);
    expect(isActive('/account', '/account', true)).toBe(true);
    expect(isActive('/account', '/account/security')).toBe(true);
  });
});
