import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInForm } from '@/features/identity/sign-in-form';
import { TwoStepCard } from '@/features/identity/two-step-card';
import { createSessionManager } from '@/lib/session/session-manager';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem, withApi } from './fake-api';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/login',
}));

const token = (value: string) => ({
  accessToken: value,
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
});
const signedOut = () => problem(401, 'auth.session_ended', 'Your session has ended.');
const me = (overrides: Record<string, unknown> = {}) => ({
  user: { id: '1', displayName: 'Njeri Mwangi', email: 'njeri@example.co.ke' },
  roles: ['admin'],
  permissions: ['roles.view'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
  ...overrides,
});
const challenge = (purpose: 'Verify' | 'Enrol') =>
  json(202, {
    challengeToken: 'challenge-1',
    purpose,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  });

beforeEach(() => {
  replace.mockReset();
  tokenStore.clear();
});
afterEach(() => vi.unstubAllGlobals());

async function enterPassword() {
  await userEvent.type(await screen.findByLabelText(/Email address/), 'njeri@example.co.ke');
  await userEvent.type(screen.getByLabelText(/^Password/), 'a long sentence for testing');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('session manager', () => {
  it('reports a second step instead of a session when the API asks for one', async () => {
    const sessions = createSessionManager(
      ORIGIN,
      vi.fn<typeof fetch>().mockResolvedValue(challenge('Verify'))
    );

    const step = await sessions.signIn('a@b.ke', 'pw');

    expect(step).toMatchObject({
      kind: 'secondStep',
      challenge: { purpose: 'Verify', challengeToken: 'challenge-1' },
    });
    expect(tokenStore.get()).toBeNull();
  });

  it('keeps the token from staff set-up and returns the recovery codes', async () => {
    const sessions = createSessionManager(
      ORIGIN,
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(json(200, { ...token('staff-token'), recoveryCodes: ['aaaa-bbbb'] }))
    );

    const codes = await sessions.confirmMfaSetUp(
      { challengeToken: 'c', purpose: 'Enrol', expiresAt: '' },
      '123456'
    );

    expect(codes).toEqual(['aaaa-bbbb']);
    expect(tokenStore.get()).toBe('staff-token');
  });
});

describe('signing in with two-step verification', () => {
  it('asks for the code, shows wrong codes on the field, then signs in', async () => {
    let attempts = 0;
    const calls = fakeApi({
      '/api/v1/auth/refresh': signedOut,
      '/api/v1/features': () => json(200, []),
      '/api/v1/auth/sign-in': () => challenge('Verify'),
      '/api/v1/auth/mfa/verify': () =>
        ++attempts === 1
          ? problem(400, 'common.validation_failed', 'One or more fields are invalid.', {
              code: [
                "That code isn't right. Check the time on your phone is set automatically, or use a recovery code.",
              ],
            })
          : json(200, token('access-1')),
      '/api/v1/auth/me': () => json(200, me()),
    });
    const { container } = withApi(<SignInForm />);

    await enterPassword();
    const code = await screen.findByLabelText(/6-digit code/);
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    await expectNoA11yViolations(container);

    await userEvent.type(code, '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText(/That code isn't right/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/6-digit code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/staff'));
    expect(calls.filter((c) => c.path === '/api/v1/auth/mfa/verify').at(-1)?.body).toEqual({
      challengeToken: 'challenge-1',
      code: '123456',
    });
  });

  it('accepts a recovery code instead', async () => {
    const calls = fakeApi({
      '/api/v1/auth/refresh': signedOut,
      '/api/v1/features': () => json(200, []),
      '/api/v1/auth/sign-in': () => challenge('Verify'),
      '/api/v1/auth/mfa/verify': () => json(200, token('access-1')),
      '/api/v1/auth/me': () => json(200, me()),
    });
    withApi(<SignInForm />);

    await enterPassword();
    await userEvent.click(
      await screen.findByRole('button', { name: "I can't use my authenticator app" })
    );
    await userEvent.type(screen.getByLabelText(/Recovery code/), 'k7mq-x2pd');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(calls.find((c) => c.path === '/api/v1/auth/mfa/verify')?.body).toMatchObject({
      code: 'k7mq-x2pd',
    });
  });

  it('starts again from the password when the challenge has ended', async () => {
    fakeApi({
      '/api/v1/auth/refresh': signedOut,
      '/api/v1/features': () => json(200, []),
      '/api/v1/auth/sign-in': () => challenge('Verify'),
      '/api/v1/auth/mfa/verify': () =>
        problem(
          401,
          'auth.mfa_challenge_ended',
          'This sign-in has expired or had too many wrong codes. Please sign in again.'
        ),
    });
    withApi(<SignInForm />);

    await enterPassword();
    await userEvent.type(await screen.findByLabelText(/6-digit code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByText('Please sign in again')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(await screen.findByLabelText(/Email address/)).toBeInTheDocument();
  });
});

describe('staff setting up two-step verification at sign-in', () => {
  it('shows the QR code and key, then the recovery codes, and only then continues', async () => {
    const calls = fakeApi({
      '/api/v1/auth/refresh': signedOut,
      '/api/v1/features': () => json(200, []),
      '/api/v1/auth/sign-in': () => challenge('Enrol'),
      '/api/v1/auth/mfa/setup': () =>
        json(200, {
          secret: 'JBSWY3DPEHPK3PXP',
          otpAuthUri: 'otpauth://totp/Phronesis%20Homeschool%3Anjeri?secret=JBSWY3DPEHPK3PXP',
        }),
      '/api/v1/auth/mfa/setup/confirm': () =>
        json(200, { ...token('staff-token'), recoveryCodes: ['k7mq-x2pd', 'abcd-efgh'] }),
      '/api/v1/auth/me': () => json(200, me()),
    });
    const { container } = withApi(<SignInForm />);

    await enterPassword();
    expect(await screen.findByText('Set up two-step verification')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /QR code/ })).toHaveAttribute(
      'src',
      expect.stringMatching(/^data:image\/svg\+xml/)
    );
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.type(screen.getByLabelText(/Code from the app/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Turn on two-step verification' }));

    expect(await screen.findByText('k7mq-x2pd')).toBeInTheDocument();
    const go = screen.getByRole('button', { name: 'Continue' });
    expect(go).toBeDisabled();
    expect(replace).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(go);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/staff'));
    expect(calls.find((c) => c.path === '/api/v1/auth/mfa/setup')?.body).toEqual({
      challengeToken: 'challenge-1',
    });
  });
});

describe('two-step verification in account settings', () => {
  it('lets a member set it up', async () => {
    tokenStore.set('token');
    const calls = fakeApi({
      '/api/v1/me/mfa': () => json(200, { enabled: false, recoveryCodesLeft: 0, required: false }),
      '/api/v1/me/mfa/setup': () =>
        json(200, {
          secret: 'JBSWY3DPEHPK3PXP',
          otpAuthUri: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP',
        }),
      '/api/v1/me/mfa/setup/confirm': () => json(200, { recoveryCodes: ['k7mq-x2pd'] }),
    });
    withApi(<TwoStepCard />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Set up two-step verification' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Enter your current password.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Current password/), 'a long pass phrase');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.type(await screen.findByLabelText(/Code from the app/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Turn on two-step verification' }));

    expect(await screen.findByText('k7mq-x2pd')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/me/mfa/setup')?.body).toEqual({
      currentPassword: 'a long pass phrase',
    });
  });

  it('does not offer staff a way to turn it off', async () => {
    tokenStore.set('token');
    fakeApi({
      '/api/v1/me/mfa': () => json(200, { enabled: true, recoveryCodesLeft: 8, required: true }),
    });
    withApi(<TwoStepCard />);

    expect(await screen.findByText('8 recovery codes left')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn off' })).not.toBeInTheDocument();
    expect(
      screen.getByText('Staff accounts must keep two-step verification on.')
    ).toBeInTheDocument();
  });

  it('warns when recovery codes are running low', async () => {
    tokenStore.set('token');
    fakeApi({
      '/api/v1/me/mfa': () => json(200, { enabled: true, recoveryCodesLeft: 2, required: false }),
    });
    withApi(<TwoStepCard />);

    expect(await screen.findByText("You're running low on recovery codes")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn off' })).toBeInTheDocument();
  });
});
