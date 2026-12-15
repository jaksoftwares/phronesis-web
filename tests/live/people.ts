import { execFileSync } from 'node:child_process';
import {
  expect,
  request,
  type APIRequestContext,
  type APIResponse,
  type Browser,
  type Page,
} from '@playwright/test';
import { API, fromBase32, linkFromEmail, MAIL, totp, WEB } from './support';

/**
 * People and records the Phase 8 and 9 journeys start from. Sign-up, applications and payments have their own
 * journeys, so here accounts are made through the API. Two things have no API and are written straight to the
 * database of a throwaway stack: a teacher who has finished onboarding, and moving a class to start about now.
 */
export const PASSWORD = 'a live journey sentence';
/** The throwaway stack's PostgreSQL container. Never point this at a database that matters. */
export const DB_CONTAINER = process.env.LIVE_DB_CONTAINER ?? '';

export async function json<T>(response: APIResponse): Promise<T> {
  expect(
    response.ok(),
    `${response.url()} answered ${response.status()}: ${await response.text()}`
  ).toBe(true);
  return (await response.json()) as T;
}

/** Runs one statement and returns the rows it reports. Values must be ids or text made by the run. */
export function sql(statement: string): string {
  expect(DB_CONTAINER, 'set LIVE_DB_CONTAINER to a throwaway database container').not.toBe('');
  return execFileSync(
    'docker',
    ['exec', DB_CONTAINER, 'psql', '-U', 'phronesis', '-v', 'ON_ERROR_STOP=1', '-tAc', statement],
    { encoding: 'utf8' }
  ).trim();
}

/** Opens modules for the run; returns the ones it opened, to close again at the end. */
export async function openModules(owner: APIRequestContext, keys: string[]): Promise<string[]> {
  const flags = await json<{ key: string; enabled: boolean }[]>(
    await owner.get('/api/v1/admin/feature-flags')
  );
  const opened = keys.filter((key) => !flags.find((f) => f.key === key)?.enabled);
  for (const key of opened)
    await json(await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: true } }));
  return opened;
}

export async function closeModules(owner: APIRequestContext, keys: string[]) {
  for (const key of keys)
    await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: false } });
}

export interface Person {
  id: string;
  email: string;
  name: string;
  api: APIRequestContext;
}

async function tokenFrom(to: string, subject: string): Promise<string> {
  const link = await linkFromEmail(to, subject);
  const token = /token=([^&]+)/.exec(link)?.[1];
  expect(token, `a token in the link of "${subject}"`).toBeTruthy();
  return decodeURIComponent(token!);
}

/** Registers, confirms the email address from the real email, and signs in. */
export async function makePerson(
  accountType: 'Learner' | 'Guardian' | 'Teacher',
  email: string,
  name: string
): Promise<Person> {
  const anonymous = await request.newContext({ baseURL: API });
  const version = async (kind: string) =>
    (await json<{ version: number }>(await anonymous.get(`/api/v1/legal/${kind}`))).version;
  const registered = await anonymous.post('/api/v1/auth/register', {
    data: {
      accountType,
      displayName: name,
      email,
      password: PASSWORD,
      termsVersion: await version('terms'),
      privacyVersion: await version('privacy'),
    },
  });
  expect(registered.ok(), `register answered ${await registered.text()}`).toBe(true);
  const confirmed = await anonymous.post('/api/v1/auth/verify-email', {
    data: { token: await tokenFrom(email, 'Confirm your email address') },
  });
  expect(confirmed.ok(), `verify answered ${await confirmed.text()}`).toBe(true);
  const api = await signedInApi(email);
  await anonymous.dispose();
  const me = await json<{ user: { id: string } }>(await api.get('/api/v1/auth/me'));
  return { id: me.user.id, email, name, api };
}

async function signedInApi(email: string): Promise<APIRequestContext> {
  const anonymous = await request.newContext({ baseURL: API });
  const { accessToken } = await json<{ accessToken: string }>(
    await anonymous.post('/api/v1/auth/sign-in', { data: { email, password: PASSWORD } })
  );
  await anonymous.dispose();
  return request.newContext({
    baseURL: API,
    extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` },
  });
}

/** A Grade 7 learner and the guardian linked to them with consent. */
export async function makeFamily(tag: string): Promise<{ learner: Person; guardian: Person }> {
  const learner = await makePerson(
    'Learner',
    `live-learner-${tag}@phronesis.local`,
    `Live Learner ${tag}`
  );
  await json(
    await learner.api.put('/api/v1/me/learner-profile', {
      data: { dateOfBirth: '2013-02-01', grade: 7, countyCode: 32, subjects: ['mathematics'] },
    })
  );
  const guardian = await makePerson(
    'Guardian',
    `live-guardian-${tag}@phronesis.local`,
    `Live Guardian ${tag}`
  );
  await json(
    await guardian.api.put('/api/v1/me/guardian-profile', {
      data: { countyCode: 32, phoneNumber: '0711000888' },
    })
  );
  const invited = await guardian.api.post('/api/v1/me/linked-learners/invitations', {
    data: { email: learner.email, relationship: 'Mother', isPrimaryPayer: true, consent: true },
  });
  expect(invited.ok(), await invited.text()).toBe(true);
  const accepted = await learner.api.post('/api/v1/links/accept', {
    data: {
      token: await tokenFrom(learner.email, 'wants to link to your Phronesis account'),
      relationship: null,
      isPrimaryPayer: false,
      consent: false,
    },
  });
  expect(accepted.ok(), await accepted.text()).toBe(true);
  return { learner, guardian };
}

/** An active Grade 7 mathematics teacher with a Teacher Arena licence, open every day from 06:00 to 22:00. */
export async function makeTeacher(owner: APIRequestContext, tag: string): Promise<Person> {
  const teacher = await makePerson(
    'Teacher',
    `live-teacher-${tag}@phronesis.local`,
    `Live Teacher ${tag}`
  );
  sql(`INSERT INTO people.teachers (id, user_id, date_of_birth, county_code, phone_number, bio, years_of_experience, status,
         created_at, updated_at, competences, qualifications, agreement_accepted_at, agreement_version, onboarding_fee_paid_at)
       VALUES (gen_random_uuid(), '${teacher.id}', '1987-04-12', 32, '+254711000888', 'Live check teacher.', 9, 'Active',
         now(), now(), '[{"Grade":7,"SubjectCode":"mathematics"}]', '[]', now(), 1, now())
       ON CONFLICT (user_id) DO UPDATE SET status = 'Active', competences = EXCLUDED.competences,
         agreement_accepted_at = now(), agreement_version = 1, onboarding_fee_paid_at = now()`);
  await grant(owner, teacher.id, 'teacher.arena_access', null);
  // Sign in again, so the session carries what an active teacher may do.
  await teacher.api.dispose();
  teacher.api = await signedInApi(teacher.email);
  return teacher;
}

export async function openWeek(teacher: Person) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  await json(
    await teacher.api.put('/api/v1/teacher/availability/weekly', {
      data: {
        weekly: days.map((day) => ({ day, window: { start: '06:00:00', end: '22:00:00' } })),
        minNoticeHours: 12,
        horizonDays: 28,
      },
    })
  );
}

/** A published one-to-one class. */
export async function makeClass(teacher: Person, title: string): Promise<string> {
  const { id } = await json<{ id: string }>(
    await teacher.api.post('/api/v1/teacher/classes', {
      data: { title, grade: 7, subjectCode: 'mathematics', durationMinutes: 60 },
    })
  );
  await json(await teacher.api.post(`/api/v1/teacher/classes/${id}/publish`));
  return id;
}

export async function grant(
  owner: APIRequestContext,
  userId: string,
  key: string,
  quantity: number | null
) {
  const response = await owner.post(`/api/v1/admin/users/${userId}/entitlements`, {
    data: { key, quantity, grades: null, startsAt: null, endsAt: null, reason: 'Live check' },
  });
  expect(response.ok(), `granting ${key}: ${await response.text()}`).toBe(true);
}

/** Moves a booked class so that it starts `minutes` from now (negative: it has started). */
export function moveClassTo(sessionId: string, minutes: number) {
  expect(sessionId).toMatch(/^[0-9a-f-]{36}$/);
  const start = `now() + interval '${minutes} minutes'`;
  const times = `starts_at = ${start}, ends_at = ${start} + interval '1 hour'`;
  sql(`UPDATE classes.class_sessions SET ${times} WHERE id = '${sessionId}'`);
  sql(`UPDATE booking.bookings SET ${times} WHERE session_id = '${sessionId}'`);
}

export async function newPage(browser: Browser, viewport = { width: 1400, height: 1000 }) {
  const context = await browser.newContext({ viewport });
  // Joining a class opens Google Meet; the run answers for it, so nothing leaves the machine.
  await context.route('https://meet.google.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Meet</title>In the meeting' })
  );
  return context.newPage();
}

/** Signs in through the sign-in page. */
export async function signIn(page: Page, email: string) {
  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function signInAs(browser: Browser, person: Person): Promise<Page> {
  const page = await newPage(browser);
  await signIn(page, person.email);
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

/** A member of staff invited for the run: accepts, sets up two-step, and reaches the console. */
export async function signInAsNewStaff(
  owner: APIRequestContext,
  browser: Browser,
  email: string,
  displayName: string,
  role: string
): Promise<Page> {
  const invited = await owner.post('/api/v1/admin/staff/invitations', {
    data: { email, displayName, roles: [role] },
  });
  expect(invited.status(), await invited.text()).toBe(201);
  const page = await newPage(browser);
  await page.goto(await linkFromEmail(email, "You're invited to join Phronesis Homeschool staff"));
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel(/Type it again/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Accept and create my account' }).click();
  await expect(page.getByText(/Welcome to the team/)).toBeVisible();

  await signIn(page, email);
  const key = (await page.locator('span.font-mono').innerText()).trim();
  await page.getByLabel(/Code from the app/).fill(totp(fromBase32(key)));
  await page.getByRole('button', { name: 'Turn on two-step verification' }).click();
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  const gate = page.getByRole('heading', { name: "We've updated our terms" });
  const home = page.getByRole('navigation').first();
  await expect(gate.or(home).first()).toBeVisible();
  if (await gate.isVisible()) {
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Accept and continue' }).click();
    // Leaving before this is saved would bring the terms back on the next page.
    await expect(gate).toHaveCount(0);
  }
  await expect(page).toHaveURL(/\/staff/);
  return page;
}

/** How many emails with this subject have reached the address. */
export async function emailCount(to: string, subject: string): Promise<number> {
  const query = encodeURIComponent(`to:${to} subject:"${subject}"`);
  const found = (await (await fetch(`${MAIL}/api/v1/search?query=${query}`)).json()) as {
    messages?: unknown[];
  };
  return found.messages?.length ?? 0;
}

export async function expectEmail(to: string, subject: string, timeout = 60_000) {
  await expect
    .poll(() => emailCount(to, subject), { message: `"${subject}" reaches ${to}`, timeout })
    .toBeGreaterThan(0);
}

/** The notice is in the person's notification centre, read through the page. */
export async function expectNotice(page: Page, title: string | RegExp) {
  await expect(async () => {
    await page.goto(`${WEB}/account/notifications`);
    await expect(page.getByRole('button', { name: title }).first()).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 60_000 });
}
