import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  fromBase32,
  linkFromEmail,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerApi,
  totp,
  WEB,
} from './support';

/**
 * Phase 2 exit check (implementation plan, Phase 2): register → verify → sign in → two-step (staff) →
 * sign out, on a real stack. Prerequisites are in tests/live/README.md.
 */
const run = Date.now();
const MEMBER = `live-learner-${run}@phronesis.local`;
const STAFF = `live-staff-${run}@phronesis.local`;
const PASSWORD = 'a live journey sentence';

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD,
  'Set LIVE_OWNER_EMAIL and LIVE_OWNER_PASSWORD (a Super Admin).'
);

// ---------------------------------------------------------------- helpers

async function signOut(page: Page) {
  await page.getByRole('button', { name: /Account menu for/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

/** New staff have accepted nothing yet, so the terms gate comes before their first page. */
async function acceptTermsIfAsked(page: Page, then: ReturnType<Page['getByRole']>) {
  const gate = page.getByRole('heading', { name: "We've updated our terms" });
  await expect(gate.or(then).first()).toBeVisible();
  if (await gate.isVisible()) {
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Accept and continue' }).click();
  }
  await expect(then).toBeVisible();
}

/** The refresh cookie is HttpOnly: nothing the page can read holds it. */
async function expectNoReadableSession(page: Page) {
  const stored = await page.evaluate(() => ({
    cookies: document.cookie,
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  expect(stored.cookies).not.toContain('phronesis_session');
  expect(stored.local.join(' ') + stored.session.join(' ')).not.toMatch(/token|session/i);
}

// ---------------------------------------------------------------- journeys

let owner: APIRequestContext;
let releasedRegistration = false;

test.beforeAll(async () => {
  owner = await ownerApi();
  for (const kind of ['terms', 'privacy']) {
    const published = await owner.get(`/api/v1/legal/${kind}`);
    expect(
      published.status(),
      `the ${kind} document must be published before sign-up can open`
    ).toBe(200);
  }
  const flags = (await (await owner.get('/api/v1/admin/feature-flags')).json()) as {
    key: string;
    enabled: boolean;
  }[];
  if (!flags.find((f) => f.key === 'registration')?.enabled) {
    // Opened for this run only, and closed again afterwards.
    expect(
      (
        await owner.put('/api/v1/admin/feature-flags/registration', { data: { enabled: true } })
      ).ok()
    ).toBe(true);
    releasedRegistration = true;
  }
});

test.afterAll(async () => {
  if (releasedRegistration) {
    await owner.put('/api/v1/admin/feature-flags/registration', { data: { enabled: false } });
  }
  await owner?.dispose();
});

test('a learner registers, confirms their email, signs in and signs out', async ({ page }) => {
  await page.goto(`${WEB}/register`);
  await page.getByRole('radio', { name: "I'm a learner" }).click();
  await page.getByLabel(/Your name/).fill('Live Learner');
  await page.getByLabel(/Email address/).fill(MEMBER);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();

  await page.goto(await linkFromEmail(MEMBER, 'Confirm your email address'));
  await expect(page.getByText('Your email address is confirmed.')).toBeVisible();

  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(MEMBER);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // Since Phase 3, a new learner gives their details before anything else.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tell us about your studies' })
  ).toBeVisible();
  await page.getByLabel(/Date of birth/).fill('2010-05-01');
  await page.getByRole('combobox', { name: /Grade/ }).click();
  await page.getByRole('option', { name: 'Grade 9' }).click();
  await page.getByRole('checkbox', { name: 'English' }).click();
  await page.getByRole('combobox', { name: /County/ }).click();
  await page.getByRole('option', { name: 'Nairobi City' }).click();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expectNoReadableSession(page);

  await signOut(page);
  await page.goto(`${WEB}/account`);
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
});

test('an invited member of staff must set up two-step before reaching the console, then signs out', async ({
  page,
}) => {
  // Sign-in is limited per address per minute; the previous journey used part of this minute's allowance.
  await page.waitForTimeout(61_000);
  const invited = await owner.post('/api/v1/admin/staff/invitations', {
    data: { email: STAFF, displayName: 'Live Staff', roles: ['support_agent'] },
  });
  expect(invited.status()).toBe(201);

  await page.goto(await linkFromEmail(STAFF, "You're invited to join Phronesis Homeschool staff"));
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel(/Type it again/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Accept and create my account' }).click();
  await expect(page.getByText(/Welcome to the team/)).toBeVisible();

  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(STAFF);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();

  // No session until two-step verification is set up.
  await expect(page.getByText('Set up two-step verification').first()).toBeVisible();
  await page.goto(`${WEB}/staff`);
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel(/Email address/).fill(STAFF);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  const key = (await page.locator('span.font-mono').innerText()).trim();
  await page.getByLabel(/Code from the app/).fill(totp(fromBase32(key)));
  await page.getByRole('button', { name: 'Turn on two-step verification' }).click();
  await expect(page.getByRole('list', { name: 'Recovery codes' })).toBeVisible();
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await acceptTermsIfAsked(page, page.getByRole('heading', { level: 1, name: 'Users' }));
  await expect(page).toHaveURL(/\/staff\/users$/);
  await expectNoReadableSession(page);

  await signOut(page);
  await page.goto(`${WEB}/staff`);
  await expect(page).toHaveURL(/\/login/);
});
