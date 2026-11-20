import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgreementsGate } from '@/features/identity/agreements-gate';
import { RegisterForm } from '@/features/identity/register-form';
import { VerifyEmail } from '@/features/identity/verify-email';
import { ApiProvider } from '@/lib/api/provider';
import { toSession } from '@/lib/session/session-manager';
import { SessionRoot } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';

let searchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => '/',
}));

const ORIGIN = 'https://api.phronesis.test';

type Handler = (request: { method: string; body: unknown }) => Response;

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

/** Routes fetch calls by path and records what was sent. */
function fakeApi(routes: Record<string, Handler>) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(String(input), init);
      const path = new URL(request.url).pathname;
      const text = await request.clone().text();
      const body = text ? (JSON.parse(text) as unknown) : undefined;
      calls.push({ path, method: request.method, body });
      const route = routes[path];
      return route ? route({ method: request.method, body }) : json(404);
    })
  );
  return calls;
}

function withApi(ui: React.ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionRoot>{ui}</SessionRoot>
    </ApiProvider>
  );
}

beforeEach(() => {
  searchParams = new URLSearchParams();
  tokenStore.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('register form', () => {
  const versions = {
    terms: { version: 3, title: 'Terms of use' },
    privacy: { version: 2, title: 'Privacy notice' },
  };

  it('is accessible and requires every field and the agreement before calling the API', async () => {
    const calls = fakeApi({});
    const { container } = withApi(<RegisterForm {...versions} />);
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Choose who the account is for.')).toBeInTheDocument();
    expect(screen.getByText('Enter your name.')).toBeInTheDocument();
    expect(screen.getByText('Use at least 12 characters.')).toBeInTheDocument();
    expect(
      screen.getByText('Accept the terms of use and privacy notice to continue.')
    ).toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/api/v1/auth/register')).toEqual([]);
  });

  it('links the documents being accepted, opening in a new tab', () => {
    fakeApi({});
    withApi(<RegisterForm {...versions} />);

    const terms = screen.getByRole('link', { name: /Terms of use/ });
    expect(terms).toHaveAttribute('href', '/legal/terms');
    expect(terms).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: /Privacy notice/ })).toHaveAttribute(
      'href',
      '/legal/privacy'
    );
  });

  it('sends the versions shown and then asks the person to check their email', async () => {
    const calls = fakeApi({
      '/api/v1/auth/register': () => json(202, { email: 'wanjiru@example.co.ke' }),
      '/api/v1/auth/verify-email/resend': () => json(202),
    });
    withApi(<RegisterForm {...versions} />);

    await userEvent.click(screen.getByLabelText("I'm a parent or guardian"));
    await userEvent.type(screen.getByLabelText(/Your name/), 'Wanjiru Kamau');
    await userEvent.type(screen.getByLabelText(/Email address/), 'wanjiru@example.co.ke');
    await userEvent.type(screen.getByLabelText(/Password/), 'a sentence I will remember');
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Check your email')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/auth/register')?.body).toEqual({
      accountType: 'Guardian',
      displayName: 'Wanjiru Kamau',
      email: 'wanjiru@example.co.ke',
      password: 'a sentence I will remember',
      termsVersion: 3,
      privacyVersion: 2,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Send a new link' }));
    expect(await screen.findByText(/a new link is on its way/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Send another link in/ })).toBeDisabled();
  });

  it('shows the API reason when the documents changed while the form was open', async () => {
    fakeApi({
      '/api/v1/auth/register': () =>
        json(400, {
          status: 400,
          code: 'common.validation_failed',
          title: 'One or more fields are invalid.',
          errors: {
            agreements: [
              'The terms or privacy notice have just been updated. Please read the current version and accept it.',
            ],
          },
        }),
    });
    withApi(<RegisterForm {...versions} />);

    await userEvent.click(screen.getByLabelText("I'm a learner"));
    await userEvent.type(screen.getByLabelText(/Your name/), 'Otieno');
    await userEvent.type(screen.getByLabelText(/Email address/), 'otieno@example.co.ke');
    await userEvent.type(screen.getByLabelText(/Password/), 'a sentence I will remember');
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText(/have just been updated/)).toBeInTheDocument();
  });
});

describe('email verification page', () => {
  it('confirms the address with the token from the link, once', async () => {
    searchParams = new URLSearchParams({ token: 'abc123' });
    const calls = fakeApi({ '/api/v1/auth/verify-email': () => json(204) });

    withApi(<VerifyEmail />);

    expect(await screen.findByText(/Your email address is confirmed/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(calls.filter((c) => c.path === '/api/v1/auth/verify-email')).toEqual([
      { path: '/api/v1/auth/verify-email', method: 'POST', body: { token: 'abc123' } },
    ]);
  });

  it('offers a new link when the old one has expired', async () => {
    searchParams = new URLSearchParams({ token: 'old' });
    const calls = fakeApi({
      '/api/v1/auth/verify-email': () =>
        json(422, {
          status: 422,
          code: 'identity.verification_link_invalid',
          title: 'This link has expired or has already been used. Ask for a new one below.',
        }),
      '/api/v1/auth/verify-email/resend': () => json(202),
    });

    withApi(<VerifyEmail />);

    expect(await screen.findByText(/has expired or has already been used/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Email address/), 'otieno@example.co.ke');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send a new link' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path === '/api/v1/auth/verify-email/resend')?.body).toEqual({
        email: 'otieno@example.co.ke',
      })
    );
  });
});

describe('updated agreements', () => {
  const me = (pending: unknown[]) => ({
    user: { id: '1', displayName: 'Amina', email: 'amina@example.co.ke' },
    roles: ['learner'],
    permissions: [],
    surfaces: ['learn', 'account'],
    pendingAgreements: pending,
  });

  it('reads pending agreements from /auth/me', () => {
    expect(
      toSession(
        me([
          { kind: 'Privacy', version: '2', title: 'Privacy notice', changeSummary: 'County.' },
        ]) as never
      ).pendingAgreements
    ).toEqual([{ kind: 'Privacy', version: 2, title: 'Privacy notice', changeSummary: 'County.' }]);
  });

  it('accepts exactly the versions shown, only after the box is ticked', async () => {
    tokenStore.set('token');
    const calls = fakeApi({
      '/api/v1/me/agreements': () => json(204),
      '/api/v1/auth/me': () => json(200, me([])),
    });
    const pending = [
      {
        kind: 'Privacy' as const,
        version: 2,
        title: 'Privacy notice',
        changeSummary: 'We now record your county.',
      },
    ];
    const { container } = withApi(<AgreementsGate pending={pending} />);

    expect(screen.getByText('We now record your county.')).toBeInTheDocument();
    const accept = screen.getByRole('button', { name: 'Accept and continue' });
    expect(accept).toBeDisabled();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(accept);

    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/auth/me')).toBe(true));
    expect(calls.find((c) => c.path === '/api/v1/me/agreements')?.body).toEqual({
      agreements: [{ kind: 'Privacy', version: 2 }],
    });
  });
});
