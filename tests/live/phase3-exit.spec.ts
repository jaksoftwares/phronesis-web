import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import {
  API,
  fromBase32,
  linkFromEmail,
  MAIL,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerApi,
  totp,
  WEB,
} from './support';

/**
 * Phase 3 exit check (implementation plan, Milestone M2), on a real stack:
 * a teacher applies → the reviewer requests changes → the teacher resubmits → interview → approval →
 * the teacher sees "complete onboarding"; documents are unreachable without authorization; and a
 * guardian links a learner with consent. Prerequisites are in tests/live/README.md.
 */
const run = Date.now();
const TEACHER = `live-teacher-${run}@phronesis.local`;
const GUARDIAN = `live-guardian-${run}@phronesis.local`;
const LEARNER = `live-learner3-${run}@phronesis.local`;
const PASSWORD = 'a live journey sentence';
const MEET = 'https://meet.google.com/liv-ephs-tre';

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD || !process.env.LIVE_OWNER_TOTP_SECRET,
  'Set LIVE_OWNER_EMAIL, LIVE_OWNER_PASSWORD and LIVE_OWNER_TOTP_SECRET (a Super Admin with two-step).'
);

// ---------------------------------------------------------------- helpers

/** A small, valid PDF, so uploads pass the content check. */
function pdf(text: string): Buffer {
  const body = `BT /F1 18 Tf 72 720 Td (${text}) Tj ET`;
  return Buffer.from(
    [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
      `4 0 obj << /Length ${body.length} >> stream`,
      body,
      'endstream endobj',
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      'trailer << /Root 1 0 R >>',
      '%%EOF',
    ].join('\n')
  );
}

const folder = mkdtempSync(join(tmpdir(), 'phronesis-live-'));
function file(name: string): string {
  const path = join(folder, name);
  writeFileSync(path, pdf(name));
  return path;
}

/** A code from a 30-second window not used yet (codes can't be reused). */
async function freshCode(): Promise<string> {
  const wait = 31 - (Math.floor(Date.now() / 1000) % 30);
  await new Promise((r) => setTimeout(r, wait * 1000));
  return totp(fromBase32(process.env.LIVE_OWNER_TOTP_SECRET!));
}

async function waitForEmail(to: string, subject: string) {
  const query = encodeURIComponent(`to:${to} subject:"${subject}"`);
  await expect
    .poll(
      async () =>
        ((await (await fetch(`${MAIL}/api/v1/search?query=${query}`)).json()) as { total?: number })
          .total ?? 0,
      { message: `"${subject}" reaches ${to}`, timeout: 30_000 }
    )
    .toBeGreaterThan(0);
}

async function signIn(page: Page, email: string) {
  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function register(page: Page, email: string, name: string, type: string) {
  await page.getByLabel(/Your name/).fill(name);
  await page.getByLabel(/Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  if (type) await page.getByRole('radio', { name: type }).click();
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await page.goto(await linkFromEmail(email, 'Confirm your email address'));
  await expect(page.getByText('Your email address is confirmed.')).toBeVisible();
  await signIn(page, email);
}

async function upload(page: Page, kind: string, name: string) {
  await page.getByRole('combobox', { name: /Kind of document/ }).click();
  await page.getByRole('option', { name: kind }).click();
  await page.locator('input[type="file"]').setInputFiles(file(name));
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.getByText(`${name} uploaded.`)).toBeVisible();
}

async function newPage(browser: Browser): Promise<Page> {
  return (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
}

// ---------------------------------------------------------------- set-up

let owner: APIRequestContext;
const opened: string[] = [];

test.beforeAll(async () => {
  owner = await ownerApi();
  for (const kind of ['terms', 'privacy']) {
    expect((await owner.get(`/api/v1/legal/${kind}`)).status(), `${kind} must be published`).toBe(
      200
    );
  }
  const flags = (await (await owner.get('/api/v1/admin/feature-flags')).json()) as {
    key: string;
    enabled: boolean;
  }[];
  for (const key of ['registration', 'teacher-applications']) {
    if (!flags.find((f) => f.key === key)?.enabled) {
      // Opened for this run only, and closed again afterwards.
      expect(
        (await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: true } })).ok()
      ).toBe(true);
      opened.push(key);
    }
  }
});

test.afterAll(async () => {
  for (const key of opened) {
    await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: false } });
  }
  await owner?.dispose();
});

// ---------------------------------------------------------------- journeys

test('a teacher applies, changes are requested, they resubmit, interview, approval, then onboarding', async ({
  browser,
}) => {
  test.setTimeout(6 * 60_000);

  // The teacher applies.
  const teacher = await newPage(browser);
  await teacher.goto(`${WEB}/login`);
  await teacher.getByRole('link', { name: 'Apply to teach' }).click();
  await teacher.getByRole('link', { name: 'Create a teacher account' }).click();
  await expect(teacher.getByRole('radio', { name: /I'm a teacher/ })).toBeChecked();
  await register(teacher, TEACHER, 'Live Teacher', '');
  await expect(teacher).toHaveURL(/\/teach$/);
  await teacher.getByRole('link', { name: 'Start your application' }).click();

  await teacher.getByLabel(/Date of birth/).fill('1987-04-12');
  await teacher.getByRole('combobox', { name: /County/ }).click();
  await teacher.getByRole('option', { name: 'Nakuru' }).click();
  await teacher.getByLabel(/Mobile number/).fill('0711 000 333');
  await teacher.getByLabel(/Years of teaching experience/).fill('9');
  await teacher
    .getByLabel(/Introduce yourself/)
    .fill(
      'I teach Biology and Chemistry to Senior School learners in Nakuru and mentor science clubs.'
    );
  await teacher
    .getByRole('textbox', { name: /^Qualification/ })
    .fill('BEd (Biology and Chemistry)');
  await teacher.getByLabel(/Where you studied/).fill('Egerton University');
  await teacher.getByLabel(/Year completed/).fill('2011');
  await teacher.getByRole('button', { name: 'Save and continue' }).click();
  await teacher.getByRole('checkbox', { name: 'Biology, Grade 10' }).click();
  await teacher.getByRole('button', { name: 'Save and continue' }).click();
  await upload(teacher, 'National ID or passport', 'live-id-blurry.pdf');
  await upload(teacher, 'Academic or professional certificate', 'live-certificate.pdf');
  await upload(teacher, 'Certificate of good conduct', 'live-good-conduct.pdf');
  await teacher.getByRole('link', { name: 'Continue to review' }).click();
  await teacher.getByRole('checkbox', { name: /I confirm that the information/ }).click();
  await teacher.getByRole('button', { name: 'Submit your application' }).click();
  await expect(teacher.getByText('Your application has been sent.')).toBeVisible();
  await waitForEmail(TEACHER, "We've received your application to teach");

  // Documents can't be reached without the reviewer permission.
  const documents = (await (
    await owner.get('/api/v1/admin/teacher-applications?stage=Waiting&size=100')
  ).json()) as {
    data: { id: string; applicantEmail: string }[];
  };
  const applicationId = documents.data.find((a) => a.applicantEmail === TEACHER)!.id;
  const review = (await (
    await owner.get(`/api/v1/admin/teacher-applications/${applicationId}`)
  ).json()) as {
    documents: { id: string }[];
  };
  const fileUrl = `${API}/api/v1/admin/teacher-applications/${applicationId}/documents/${review.documents[0]!.id}/file`;
  expect((await fetch(fileUrl)).status, 'anonymous').toBe(401);
  // A separate API session for the applicant, so the browser's own session is left alone.
  const teacherToken = (
    (await (
      await fetch(`${API}/api/v1/auth/sign-in`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: TEACHER, password: PASSWORD }),
      })
    ).json()) as { accessToken: string }
  ).accessToken;
  expect(
    (await fetch(fileUrl, { headers: { Authorization: `Bearer ${teacherToken}` } })).status,
    'the applicant'
  ).toBe(403);

  // The reviewer (the owner, a Super Admin) requests changes.
  const reviewer = await newPage(browser);
  await reviewer.goto(`${WEB}/login`);
  await reviewer.getByLabel(/Email address/).fill(OWNER_EMAIL);
  await reviewer.getByLabel(/^Password/).fill(OWNER_PASSWORD);
  await reviewer.getByRole('button', { name: 'Sign in' }).click();
  await reviewer.getByLabel('6-digit code').fill(await freshCode());
  await reviewer.getByRole('button', { name: 'Verify' }).click();
  await reviewer.getByRole('link', { name: 'Teacher applications' }).click();
  await reviewer.goto(`${WEB}/staff/teacher-applications/${applicationId}`);
  await reviewer.getByRole('button', { name: 'Start review' }).click();
  await expect(reviewer.getByText('The application is assigned to you.')).toBeVisible();
  await reviewer.getByRole('button', { name: 'Open live-id-blurry.pdf' }).click();
  await expect(reviewer.getByRole('dialog').locator('iframe')).toBeVisible();
  await reviewer.keyboard.press('Escape');
  await reviewer.getByRole('button', { name: "Don't accept live-id-blurry.pdf" }).click();
  await reviewer.getByRole('dialog').getByRole('textbox').fill('Too blurry to read.');
  await reviewer.getByRole('dialog').getByRole('button', { name: "Don't accept" }).click();
  await reviewer.getByRole('button', { name: 'Request changes' }).click();
  await reviewer
    .getByRole('dialog')
    .getByRole('textbox')
    .fill('Please upload a clear copy of your ID.');
  await reviewer.getByRole('dialog').getByRole('button', { name: 'Request changes' }).click();
  await expect(
    reviewer.getByText('Changes requested. The applicant has been emailed.')
  ).toBeVisible();
  await waitForEmail(TEACHER, 'Your application to teach needs some changes');

  // The teacher makes the change and resubmits.
  await teacher.goto(`${WEB}/teach`);
  await expect(teacher.getByText('Please upload a clear copy of your ID.').first()).toBeVisible();
  await teacher.getByRole('link', { name: 'Fill in your documents' }).click();
  await upload(teacher, 'National ID or passport', 'live-id-clear.pdf');
  await teacher.getByRole('button', { name: 'Remove live-id-blurry.pdf' }).click();
  await teacher.getByRole('dialog').getByRole('button', { name: 'Remove document' }).click();
  await teacher.getByRole('link', { name: 'Continue to review' }).click();
  await teacher.getByRole('checkbox', { name: /I confirm that the information/ }).click();
  await teacher.getByRole('button', { name: 'Send your application again' }).click();
  await expect(teacher.getByText('Your application has been sent again.')).toBeVisible();

  // Interview, then approval.
  await reviewer.reload();
  await reviewer.getByRole('button', { name: 'Start review' }).click();
  await expect(reviewer.getByText('The application is assigned to you.')).toBeVisible();
  const tomorrow = new Date(Date.now() + 27 * 3_600_000).toISOString().slice(0, 10);
  await reviewer.getByLabel(/Date and time/).fill(`${tomorrow}T10:30`);
  await reviewer.getByLabel(/Google Meet link/).fill(MEET);
  await reviewer.getByRole('button', { name: 'Invite to interview' }).click();
  await expect(
    reviewer.getByText('Interview arranged. The applicant has been invited.')
  ).toBeVisible();
  await waitForEmail(TEACHER, "You're invited to an interview");
  await teacher.goto(`${WEB}/teach`);
  await expect(teacher.getByRole('link', { name: MEET })).toBeVisible();

  for (const name of ['live-id-clear.pdf', 'live-certificate.pdf', 'live-good-conduct.pdf']) {
    await reviewer.getByRole('button', { name: `Accept ${name}`, exact: true }).click();
    await expect(reviewer.getByRole('button', { name: `Accept ${name}`, exact: true })).toHaveCount(
      0
    );
  }
  for (const label of [
    'Identity confirmed',
    'Qualifications confirmed',
    'Good conduct confirmed',
    'Subjects fit',
  ]) {
    await reviewer.getByRole('checkbox', { name: new RegExp(label) }).click();
    await expect(reviewer.getByRole('checkbox', { name: new RegExp(label) })).toBeChecked();
  }
  await expect(reviewer.getByRole('button', { name: 'Approve' })).toBeEnabled();
  await reviewer.getByRole('button', { name: 'Approve' }).click();
  await reviewer
    .getByRole('dialog')
    .getByRole('textbox')
    .fill('Clear documents and a good interview.');
  await reviewer.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(reviewer.getByText('Approved. The applicant has been emailed.')).toBeVisible();
  await waitForEmail(TEACHER, 'Your application to teach has been approved');

  // The teacher sees "complete onboarding", and accepts the agreement if Phronesis has published it.
  await teacher.goto(`${WEB}/teach`);
  await expect(teacher.getByRole('heading', { name: 'Complete your onboarding' })).toBeVisible();
  const agreement = await owner.get('/api/v1/legal/teacher-agreement');
  if (agreement.ok()) {
    await teacher.getByRole('checkbox', { name: /I have read and accept/ }).click();
    await teacher.getByRole('button', { name: 'Accept the agreement' }).click();
    await expect(teacher.getByText(/^Accepted on/)).toBeVisible();
  } else {
    await expect(teacher.getByText(/hasn't published the teacher agreement yet/)).toBeVisible();
  }
  await expect(teacher.getByText(/Not paid yet/)).toBeVisible();
});

test('a guardian links a learner with consent', async ({ browser }) => {
  const guardian = await newPage(browser);
  await guardian.goto(`${WEB}/register`);
  await register(guardian, GUARDIAN, 'Live Guardian', "I'm a parent or guardian");
  await guardian.getByRole('combobox', { name: /County/ }).click();
  await guardian.getByRole('option', { name: 'Nakuru' }).click();
  await guardian.getByLabel(/Mobile number/).fill('0711 000 444');
  await guardian.getByRole('button', { name: 'Save and continue' }).click();
  await expect(guardian).toHaveURL(/\/family$/);

  const learner = await newPage(browser);
  await learner.goto(`${WEB}/register`);
  await register(learner, LEARNER, 'Live Learner', "I'm a learner");
  await learner.getByLabel(/Date of birth/).fill('2013-02-01');
  await learner.getByRole('combobox', { name: /Grade/ }).click();
  await learner.getByRole('option', { name: 'Grade 7' }).click();
  await learner.getByRole('checkbox', { name: 'English' }).click();
  await learner.getByRole('combobox', { name: /County/ }).click();
  await learner.getByRole('option', { name: 'Nakuru' }).click();
  await learner.getByRole('button', { name: 'Save and continue' }).click();
  await expect(learner.getByText('A parent or guardian needs to be linked')).toBeVisible();

  await guardian.getByRole('button', { name: 'Link a learner' }).first().click();
  const dialog = guardian.getByRole('dialog');
  await dialog.getByLabel(/email address/).fill(LEARNER);
  await dialog.getByRole('combobox', { name: /You are their/ }).click();
  await guardian.getByRole('option', { name: 'Mother' }).click();
  await dialog.getByRole('checkbox', { name: /I consent/ }).click();
  await dialog.getByRole('button', { name: 'Send invitation' }).click();
  await expect(guardian.getByText('Waiting for them')).toBeVisible();

  await learner.goto(await linkFromEmail(LEARNER, 'wants to link to your Phronesis account'));
  await learner.getByRole('button', { name: 'Accept and link' }).click();
  await expect(learner.getByText("You're linked")).toBeVisible();

  await guardian.reload();
  await expect(guardian.getByRole('list', { name: 'Linked learners' })).toContainText(
    'Live Learner'
  );
  await learner.goto(`${WEB}/account`);
  await expect(learner.getByText('Learner details')).toBeVisible();
  await expect(learner.getByText('A parent or guardian needs to be linked')).toHaveCount(0);
});
