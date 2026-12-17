import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticatedFetch } from '@/lib/api/client';
import { ApiProvider } from '@/lib/api/provider';
import { landingFor } from '@/lib/landing';
import { safeNext } from '@/lib/navigation';
import type { Session } from '@/lib/session/permissions';
import { createSessionManager } from '@/lib/session/session-manager';
import { SessionRoot } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { SignInForm } from '@/features/identity/sign-in-form';
import { expectNoA11yViolations } from '../axe';

const replace = vi.fn();
let searchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => '/login',
}));

const ORIGIN = 'https://api.phronesis.test';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

const token = (value: string) => ({
  accessToken: value,
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
});
const problem = (status: number, code: string, title: string) =>
  json(status, { status, code, title });

const me = {
  user: { id: '0190', displayName: 'Amina Otieno', email: 'amina@example.co.ke' },
  roles: ['learner'],
  permissions: [],
  surfaces: ['learn', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

beforeEach(() => tokenStore.clear());
afterEach(() => {
  tokenStore.clear();
  vi.useRealTimers();
});

describe('session manager', () => {
  it('keeps the access token in memory only and never sees the refresh token', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(json(200, token('access-1')));
    const sessions = createSessionManager(ORIGIN, fetchMock);

    expect(await sessions.refresh()).toBe(true);

    expect(tokenStore.get()).toBe('access-1');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`${ORIGIN}/api/v1/auth/refresh`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('shares one refresh between concurrent callers', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(json(200, token('access-1')));
    const sessions = createSessionManager(ORIGIN, fetchMock);

    const results = await Promise.all([sessions.refresh(), sessions.refresh(), sessions.refresh()]);

    expect(results).toEqual([true, true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once when another tab refreshed at the same moment', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(problem(401, 'auth.refresh_superseded', 'Refreshed in another tab.'))
      .mockResolvedValueOnce(json(200, token('access-2')));
    const sessions = createSessionManager(ORIGIN, fetchMock);

    expect(await sessions.refresh()).toBe(true);
    expect(tokenStore.get()).toBe('access-2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports no session and clears the token when the session has ended', async () => {
    tokenStore.set('stale');
    const sessions = createSessionManager(
      ORIGIN,
      vi.fn<typeof fetch>().mockResolvedValue(problem(401, 'auth.session_ended', 'Ended.'))
    );

    expect(await sessions.refresh()).toBe(false);
    expect(tokenStore.get()).toBeNull();
  });

  it('renews the access token a minute before it expires', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json(200, { accessToken: 'a', expiresAt: new Date(Date.now() + 600_000).toISOString() })
      )
      .mockResolvedValueOnce(json(200, token('b')));
    const sessions = createSessionManager(ORIGIN, fetchMock);
    await sessions.refresh();

    await vi.advanceTimersByTimeAsync(538_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(tokenStore.get()).toBe('b');
  });

  it('passes the refusal from sign-in through as an ApiError', async () => {
    const sessions = createSessionManager(
      ORIGIN,
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(problem(403, 'auth.account_locked', 'Too many incorrect attempts.'))
    );

    await expect(sessions.signIn('a@b.ke', 'x')).rejects.toMatchObject({
      status: 403,
      code: 'auth.account_locked',
      message: 'Too many incorrect attempts.',
    });
    expect(tokenStore.get()).toBeNull();
  });

  it('signs out locally even when the network is down', async () => {
    tokenStore.set('access');
    const sessions = createSessionManager(
      ORIGIN,
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'))
    );

    await sessions.signOut();

    expect(tokenStore.get()).toBeNull();
  });
});

describe('authenticated fetch', () => {
  it('renews an expired token once and repeats the request', async () => {
    tokenStore.set('expired');
    const seen: (string | null)[] = [];
    const send = vi.fn(async (request: Request) => {
      seen.push(request.headers.get('Authorization'));
      return seen.length === 1
        ? new Response(null, { status: 401 })
        : new Response('{}', { status: 200 });
    });
    const refresh = vi.fn(async () => {
      tokenStore.set('fresh');
      return true;
    });

    const response = await authenticatedFetch(
      refresh,
      send
    )(new Request(`${ORIGIN}/api/v1/admin/roles`));

    expect(response.status).toBe(200);
    expect(seen).toEqual(['Bearer expired', 'Bearer fresh']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not try to renew for signed-out callers or the auth endpoints themselves', async () => {
    const refresh = vi.fn(async () => true);
    const unauthorised = vi.fn(async () => new Response(null, { status: 401 }));

    await authenticatedFetch(refresh, unauthorised)(new Request(`${ORIGIN}/api/v1/admin/roles`));
    tokenStore.set('token');
    await authenticatedFetch(refresh, unauthorised)(new Request(`${ORIGIN}/api/v1/auth/me`));

    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('sign-in redirects', () => {
  it.each([
    ['/account', '/account'],
    ['/staff/users?page=2#top', '/staff/users?page=2#top'],
    ['https://evil.example/account', null],
    ['//evil.example', null],
    ['/\\evil.example', null],
    ['javascript:alert(1)', null],
    ['/login', null],
    [null, null],
  ])('honours %s as %s', (next, expected) => {
    expect(safeNext(next)).toBe(expected);
  });

  it('lands everyone on a built surface', () => {
    const session = (surfaces: Session['surfaces']): Session => ({
      user: { id: '1', displayName: 'A', email: 'a@b.ke' },
      roles: [],
      permissions: [],
      surfaces,
      pendingAgreements: [],
      profilesToComplete: [],
      mfa: { enabled: false, staffAccessNeedsSetUp: false },
    });
    expect(landingFor(session(['staff', 'account']))).toBe('/account');
    expect(landingFor(session(['learn', 'account']))).toBe('/account');
    expect(landingFor(session(['teach', 'account']))).toBe('/teach');
  });
});

describe('sign-in form', () => {
  function renderForm(routes: Record<string, () => Response>) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
        const route = routes[path];
        return route ? route() : new Response(null, { status: 404 });
      })
    );
    return render(
      <ApiProvider apiOrigin={ORIGIN}>
        <SessionRoot>
          <SignInForm />
        </SessionRoot>
      </ApiProvider>
    );
  }

  beforeEach(() => {
    replace.mockReset();
    searchParams = new URLSearchParams();
  });
  afterEach(() => vi.unstubAllGlobals());

  const signedOut = () => problem(401, 'auth.session_ended', 'Your session has ended.');

  it('is accessible and checks the fields before calling the API', async () => {
    const { container } = renderForm({ '/api/v1/auth/refresh': signedOut });
    const submit = await screen.findByRole('button', { name: 'Sign in' });
    await expectNoA11yViolations(container);

    await userEvent.click(submit);

    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Email address/)).toHaveAttribute('aria-invalid', 'true');
  });

  it("shows the API's reason when sign-in is refused", async () => {
    renderForm({
      '/api/v1/auth/refresh': signedOut,
      '/api/v1/auth/sign-in': () =>
        problem(401, 'auth.invalid_credentials', 'The email address or password is incorrect.'),
    });

    await userEvent.type(await screen.findByLabelText(/Email address/), 'amina@example.co.ke');
    await userEvent.type(screen.getByLabelText(/Password/), 'wrong password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't sign you in");
    expect(alert).toHaveTextContent('The email address or password is incorrect.');
    expect(replace).not.toHaveBeenCalled();
  });

  it('signs in and returns the person to where they were going', async () => {
    searchParams = new URLSearchParams({ next: '/account?tab=security' });
    renderForm({
      '/api/v1/auth/refresh': signedOut,
      '/api/v1/auth/sign-in': () => json(200, token('access-1')),
      '/api/v1/auth/me': () => json(200, me),
    });

    await userEvent.type(await screen.findByLabelText(/Email address/), 'amina@example.co.ke');
    await userEvent.type(screen.getByLabelText(/Password/), 'correct horse battery staple');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/account?tab=security'));
    expect(tokenStore.get()).toBe('access-1');
  });

  it('sends someone who is already signed in straight on', async () => {
    renderForm({
      '/api/v1/auth/refresh': () => json(200, token('access-1')),
      '/api/v1/auth/me': () => json(200, me),
    });

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/account'));
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
  });
});
