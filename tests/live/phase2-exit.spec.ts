import { createHmac } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Phase 2 exit check (implementation plan, Phase 2): register → verify → sign in → two-step (staff) →
 * sign out, on a real stack. Prerequisites are in tests/live/README.md.
 */
const API = process.env.LIVE_API_URL ?? 'http://localhost:5145';
const MAIL = process.env.LIVE_MAILPIT_URL ?? 'http://localhost:8040';
const WEB = process.env.LIVE_WEB_URL ?? 'http://localhost:3318';
const OWNER_EMAIL = process.env.LIVE_OWNER_EMAIL ?? '';
const OWNER_PASSWORD = process.env.LIVE_OWNER_PASSWORD ?? '';
const run = Date.now();
const MEMBER = `live-learner-${run}@phronesis.local`;
const STAFF = `live-staff-${run}@phronesis.local`;
const PASSWORD = 'a live journey sentence';

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD,
  'Set LIVE_OWNER_EMAIL and LIVE_OWNER_PASSWORD (a Super Admin).'
);

// ---------------------------------------------------------------- helpers

function fromBase32(value: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let buffer = 0;
  let bits = 0;
  const out: number[] = [];
  for (const c of value.replace(/\s/g, '').toUpperCase()) {
    buffer = (buffer << 5) | alphabet.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 6238 code for the current 30-second step. */
function totp(secret: Buffer): string {
  const counter = Buffer.alloc(8);
  counter.writeBigInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', secret).update(counter).digest();
  const o = h[h.length - 1]! & 15;
  const n = ((h[o]! & 127) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(n % 1_000_000).padStart(6, '0');
}

/** The first link in the newest email to `to` with `subject`, waiting for it to arrive. */
async function linkFromEmail(to: string, subject: string): Promise<string> {
  const query = encodeURIComponent(`to:${to} subject:"${subject}"`);
  for (let i = 0; i < 30; i++) {
    const found = (await (await fetch(`${MAIL}/api/v1/search?query=${query}`)).json()) as {
      messages?: { ID: string }[];
    };
    const id = found.messages?.[0]?.ID;
    if (id) {
      const message = (await (await fetch(`${MAIL}/api/v1/message/${id}`)).json()) as {
        HTML: string;
      };
      const href = /href="([^"]+)"/.exec(message.HTML)?.[1];
      if (href) return href.replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`No email "${subject}" reached ${to}.`);
}

/** The Super Admin's API session, for setting up what the journeys need. */
async function ownerApi(): Promise<APIRequestContext> {
  const anonymous = await request.newContext({ baseURL: API });
  const attempt = () =>
    anonymous.post('/api/v1/auth/sign-in', {
      data: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
    });
  let signIn = await attempt();
  if (signIn.status() === 429) {
    // A run straight after another can meet the per-minute sign-in limit; wait it out once.
    await new Promise((r) => setTimeout(r, 61_000));
    signIn = await attempt();
  }
  expect(signIn.status(), 'the owner signs in with a password').toBe(202);
  const challenge = (await signIn.json()) as { challengeToken: string; purpose: string };

  let token: string;
  if (challenge.purpose === 'Enrol') {
    // First run against a fresh owner: set two-step up and keep the key for later runs.
    const setup = (await (
      await anonymous.post('/api/v1/auth/mfa/setup', {
        data: { challengeToken: challenge.challengeToken },
      })
    ).json()) as { secret: string };
    mkdirSync('.live', { recursive: true });
    writeFileSync('.live/owner-totp.txt', setup.secret);
    const confirmed = await anonymous.post('/api/v1/auth/mfa/setup/confirm', {
      data: { challengeToken: challenge.challengeToken, code: totp(fromBase32(setup.secret)) },
    });
    expect(confirmed.status()).toBe(200);
    token = ((await confirmed.json()) as { accessToken: string }).accessToken;
  } else {
    const secret = process.env.LIVE_OWNER_TOTP_SECRET;
    expect(secret, "set LIVE_OWNER_TOTP_SECRET to the owner's authenticator key").toBeTruthy();
    const verified = await anonymous.post('/api/v1/auth/mfa/verify', {
      data: { challengeToken: challenge.challengeToken, code: totp(fromBase32(secret!)) },
    });
    expect(verified.status()).toBe(200);
    token = ((await verified.json()) as { accessToken: string }).accessToken;
  }

  await anonymous.dispose();
  return request.newContext({
    baseURL: API,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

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
