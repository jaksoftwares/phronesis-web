import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The sign-in journey in the production build. The API is answered by route handlers (this suite runs
 * without a backend); the same journey against the real API is part of the staging E2E run.
 */
const API = 'http://localhost:5145/api/v1';

const me = {
  user: {
    id: '01900000-0000-7000-8000-000000000001',
    displayName: 'Amina Otieno',
    email: 'amina@example.co.ke',
  },
  roles: ['learner'],
  permissions: [],
  surfaces: ['learn', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

async function fakeApi(page: Page, options: { signedIn?: boolean } = {}) {
  let signedIn = options.signedIn ?? false;
  const calls: string[] = [];
  const problem = (status: number, code: string, title: string) => ({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code, title }),
  });
  const token = () => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      accessToken: 'access',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    }),
  });

  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    calls.push(`${request.method()} ${path}`);
    const cors = {
      'access-control-allow-origin': new URL(page.url() || 'http://localhost:3317').origin,
      'access-control-allow-credentials': 'true',
    };

    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          ...cors,
          'access-control-allow-headers': 'authorization,content-type,x-correlation-id',
          'access-control-allow-methods': 'GET,POST',
        },
      });
    }
    if (path === '/auth/refresh') {
      return route.fulfill({
        ...(signedIn ? token() : problem(401, 'auth.session_ended', 'Your session has ended.')),
        headers: cors,
      });
    }
    if (path === '/auth/sign-in') {
      const body = request.postDataJSON() as { password: string };
      if (body.password !== 'correct horse battery staple') {
        return route.fulfill({
          ...problem(
            401,
            'auth.invalid_credentials',
            'The email address or password is incorrect.'
          ),
          headers: cors,
        });
      }
      signedIn = true;
      return route.fulfill({ ...token(), headers: cors });
    }
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(me),
        headers: cors,
      });
    }
    if (path === '/auth/sign-out') {
      signedIn = false;
      return route.fulfill({ status: 204, headers: cors });
    }
    const fixtures: Record<string, unknown> = {
      '/me/mfa': { enabled: false, recoveryCodesLeft: 0, required: false },
      '/me/sessions': [
        {
          id: '01900000-0000-7000-8000-0000000000a1',
          device: 'Chrome on Windows',
          ipAddress: '41.90.1.2',
          startedAt: '2026-11-20T08:00:00Z',
          lastActiveAt: '2026-11-21T08:00:00Z',
          current: true,
          twoStepVerified: false,
        },
        {
          id: '01900000-0000-7000-8000-0000000000a2',
          device: 'Chrome on Android',
          ipAddress: null,
          startedAt: '2026-11-18T08:00:00Z',
          lastActiveAt: '2026-11-19T13:00:00Z',
          current: false,
          twoStepVerified: false,
        },
      ],
      '/me/agreements': [
        {
          kind: 'Terms',
          version: 1,
          title: 'Terms of use',
          acceptedAt: '2026-11-10T08:00:00Z',
          isCurrent: true,
        },
      ],
    };
    if (signedIn && request.method() === 'GET' && path in fixtures) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(fixtures[path]),
        headers: cors,
      });
    }
    if (path === '/features') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '[]',
        headers: cors,
      });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
  return calls;
}

test('a signed-out visitor is sent to sign in and brought back afterwards', async ({ page }) => {
  await fakeApi(page);

  await page.goto('/account');

  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(page).toHaveTitle('Sign in | Phronesis Homeschool');

  await page.getByLabel('Email address').fill('amina@example.co.ke');
  await page.getByLabel('Password').fill('wrong password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: "We couldn't sign you in" })
  ).toContainText('The email address or password is incorrect.');

  await page.getByLabel('Password').fill('correct horse battery staple');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expect(page.getByText('amina@example.co.ke').first()).toBeVisible();
  await expect(page.getByText('Learner', { exact: true })).toBeVisible();
});

test('signing out returns to the sign-in page and the account is no longer reachable', async ({
  page,
}) => {
  const calls = await fakeApi(page, { signedIn: true });

  await page.goto('/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();

  await page.getByRole('button', { name: 'Account menu for Amina Otieno' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();

  await expect(page).toHaveURL(/\/login$/);
  expect(calls).toContain('POST /auth/sign-out');
  await page.goto('/account');
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
});

test('the sign-in and account pages meet WCAG 2.2 AA', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  const signIn = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(signIn.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

  await page.getByLabel('Email address').fill('amina@example.co.ke');
  await page.getByLabel('Password').fill('correct horse battery staple');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  const account = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(account.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('the security and agreements pages meet WCAG 2.2 AA', async ({ page, isMobile }) => {
  await fakeApi(page, { signedIn: true });
  const scan = async () =>
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => `${v.id}: ${v.help}`);

  await page.goto('/account/security');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign-in and security' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Signed-in devices' })).toContainText(
    'Chrome on Android'
  );
  if (!isMobile) {
    // The sidebar (a drawer on phones) marks only the page you're on.
    await expect(page.getByRole('link', { name: 'Sign-in and security' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(page.getByRole('link', { name: 'Your account' })).not.toHaveAttribute(
      'aria-current',
      'page'
    );
  }
  expect(await scan()).toEqual([]);

  await page.goto('/account/agreements');
  await expect(page.getByRole('list', { name: 'Accepted agreements' })).toContainText(
    'Terms of use, version 1'
  );
  expect(await scan()).toEqual([]);
});

test('the refresh token never reaches page storage', async ({ page }) => {
  await fakeApi(page, { signedIn: true });
  await page.goto('/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();

  const stored = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
    cookies: document.cookie,
  }));
  expect(stored.local.filter((k) => k !== 'phronesis.theme')).toEqual([]);
  expect(stored.session).toEqual([]);
  expect(stored.cookies).not.toContain('phronesis_session');
});
