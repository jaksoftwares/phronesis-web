import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  expect,
  request,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from '@playwright/test';
import {
  API,
  fromBase32,
  linkFromEmail,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerApi,
  totp,
  WEB,
} from './support';

/**
 * Phase 5 exit check (implementation plan, M3): a resource is drafted, a reviewer requests changes, the author
 * revises, the reviewer approves and schedules it, it is published when its time comes, and a learner finds it
 * by search and views it; a premium file is unreachable without entitlement, tested with direct addresses.
 * Runs on a real stack. Teachers contribute only once their onboarding fee is paid (D-030, Phase 7), so the
 * author is the owner (content staff) and the reviewer an Academic Reviewer invited for the run. The resource is
 * withdrawn at the end. Prerequisites are in tests/live/README.md.
 */
const run = Date.now();
/** A made-up word only this run's resource contains, so the search finds exactly it. */
const WORD = `zq${run.toString(36).replace(/[0-9]/g, (d) => 'abcdefghij'[Number(d)]!)}`;
const TITLE = `Live check notes ${WORD}`;
const REVIEWER = `live-reviewer5-${run}@phronesis.local`;
const LEARNER = `live-learner5-${run}@phronesis.local`;
const PASSWORD = 'a live journey sentence';
const PAGES = 5;

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD || !process.env.LIVE_OWNER_TOTP_SECRET,
  'Set LIVE_OWNER_EMAIL, LIVE_OWNER_PASSWORD and LIVE_OWNER_TOTP_SECRET (a Super Admin with two-step).'
);

/** A valid PDF with a cross-reference table and one line of text per page, as real documents have. */
function pdf(pages: number, label: string): Buffer {
  const objects: string[] = [];
  const kids: string[] = [];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(''); // pages tree, filled in below
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for (let i = 1; i <= pages; i++) {
    const stream = `BT /F1 24 Tf 72 720 Td (${label} page ${i}) Tj ET`;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const content = objects.length;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${content} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`
    );
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages} >>`;

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(body));
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body);
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

/** Pages in a PDF the API sent (its page objects, compressed or not, each say /Type /Page). */
function pageCount(file: Buffer): number {
  return (file.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
}

/** Local "YYYY-MM-DDTHH:mm", as a datetime-local input takes it. */
function localMinute(at: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}T${p(at.getHours())}:${p(at.getMinutes())}`;
}

/** A code from a 30-second window not used yet (codes can't be reused). */
async function freshCode(): Promise<string> {
  const wait = 31 - (Math.floor(Date.now() / 1000) % 30);
  await new Promise((r) => setTimeout(r, wait * 1000));
  return totp(fromBase32(process.env.LIVE_OWNER_TOTP_SECRET!));
}

let owner: APIRequestContext;
let resourceId: string | null = null;
const opened: string[] = [];

test.beforeAll(async () => {
  owner = await ownerApi();
  const flags = (await (await owner.get('/api/v1/admin/feature-flags')).json()) as {
    key: string;
    enabled: boolean;
  }[];
  for (const key of ['registration', 'library']) {
    if (!flags.find((f) => f.key === key)?.enabled) {
      expect(
        (await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: true } })).ok()
      ).toBe(true);
      opened.push(key);
    }
  }
});

test.afterAll(async () => {
  // The test resource is withdrawn, so learners never see it again.
  if (resourceId) await owner.post(`/api/v1/admin/resources/${resourceId}/archive`);
  for (const key of opened)
    await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: false } });
  await owner?.dispose();
});

async function newPage(browser: Browser): Promise<Page> {
  return (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
}

async function signInAsOwner(page: Page) {
  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(OWNER_EMAIL);
  await page.getByLabel(/^Password/).fill(OWNER_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('6-digit code').fill(await freshCode());
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL(/\/staff/);
}

/** An Academic Reviewer invited for the run: accepts, sets up two-step, and reaches the console. */
async function signInAsNewReviewer(page: Page) {
  const invited = await owner.post('/api/v1/admin/staff/invitations', {
    data: { email: REVIEWER, displayName: 'Live Reviewer', roles: ['academic_reviewer'] },
  });
  expect(invited.status()).toBe(201);
  await page.goto(
    await linkFromEmail(REVIEWER, "You're invited to join Phronesis Homeschool staff")
  );
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel(/Type it again/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Accept and create my account' }).click();
  await expect(page.getByText(/Welcome to the team/)).toBeVisible();

  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(REVIEWER);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  const key = (await page.locator('span.font-mono').innerText()).trim();
  await page.getByLabel(/Code from the app/).fill(totp(fromBase32(key)));
  await page.getByRole('button', { name: 'Turn on two-step verification' }).click();
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  // New terms may be waiting for acceptance before the console opens.
  const gate = page.getByRole('heading', { name: "We've updated our terms" });
  const home = page.getByRole('link', { name: 'Content review' });
  await expect(gate.or(home).first()).toBeVisible();
  if (await gate.isVisible()) {
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Accept and continue' }).click();
  }
  await expect(home).toBeVisible();
}

async function openForReview(reviewer: Page) {
  await reviewer.goto(`${WEB}/staff/content-review`);
  await reviewer.getByRole('link', { name: TITLE }).click();
  await reviewer.getByRole('button', { name: 'Take this review' }).click();
  await expect(reviewer.getByText('Reviewer: you')).toBeVisible();
}

test('a resource is reviewed, revised, approved, scheduled and published, then a learner finds it and sees only its preview', async ({
  browser,
}) => {
  test.setTimeout(12 * 60_000);
  const folder = mkdtempSync(join(tmpdir(), 'phronesis-live5-'));
  const document = join(folder, 'live-notes.pdf');
  writeFileSync(document, pdf(PAGES, WORD));

  const reviewer = await newPage(browser);
  await signInAsNewReviewer(reviewer);

  // The author drafts it in the content studio: details, the PDF, the curriculum, then sends it for review.
  const author = await newPage(browser);
  await signInAsOwner(author);
  await author.getByRole('link', { name: 'Content', exact: true }).click();
  await author.getByRole('button', { name: 'New resource' }).click();
  await author
    .getByRole('dialog')
    .getByLabel(/^Title/)
    .fill(TITLE);
  await author
    .getByRole('dialog')
    .getByLabel(/^Description/)
    .fill(`Notes for the live check ${WORD}.`);
  await author.getByRole('dialog').getByRole('button', { name: 'Start draft' }).click();
  await expect(author).toHaveURL(/\/staff\/content\/[0-9a-f-]{36}$/);
  resourceId = author.url().split('/').pop()!;

  await author.locator('input[type="file"]').first().setInputFiles(document);
  await author.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(author.getByText(`${PAGES} pages`)).toBeVisible();
  await author.getByRole('checkbox', { name: 'Grade 7' }).click();
  await author.getByRole('checkbox', { name: 'Mathematics' }).click();
  await author.getByRole('button', { name: 'Save curriculum' }).click();
  await expect(author.getByText('Saved.').first()).toBeVisible();
  await author.getByRole('button', { name: 'Send for review' }).click();
  await author.getByRole('dialog').getByRole('button', { name: 'Send for review' }).click();
  await expect(author.getByText('Waiting for review').first()).toBeVisible();

  // The reviewer asks for changes; the author is emailed and sees it in the conversation.
  await openForReview(reviewer);
  await reviewer.getByRole('button', { name: 'Request changes' }).click();
  await reviewer
    .getByRole('dialog')
    .getByLabel(/What should change/)
    .fill('Add a summary at the end.');
  await reviewer
    .getByRole('dialog')
    .getByRole('button', { name: 'Send back to the author' })
    .click();
  await expect(reviewer.getByText('Changes requested').first()).toBeVisible();
  await linkFromEmail(OWNER_EMAIL, `Changes requested: ${TITLE}`);

  // The author revises and sends it again.
  await author.reload();
  await expect(author.getByText('Add a summary at the end.')).toBeVisible();
  await author.getByLabel(/^Description/).fill(`Notes for the live check ${WORD}, with a summary.`);
  await author.getByRole('button', { name: 'Save details' }).click();
  await expect(author.getByText('Saved.').first()).toBeVisible();
  await author.getByRole('button', { name: 'Send for review' }).click();
  await author
    .getByRole('dialog')
    .getByLabel(/What's in this version/)
    .fill('Summary added');
  await author.getByRole('dialog').getByRole('button', { name: 'Send for review' }).click();
  await expect(author.getByText('Waiting for review').first()).toBeVisible();

  // The reviewer confirms every check, approves and schedules it two minutes ahead (D-031).
  await openForReview(reviewer);
  for (const check of [
    'Fits the curriculum',
    'Accurate',
    'Clear language',
    'Rights in order',
    'Safe for children',
  ]) {
    await reviewer.getByRole('checkbox', { name: new RegExp(`^${check}`) }).click();
    await expect(reviewer.getByRole('checkbox', { name: new RegExp(`^${check}`) })).toBeChecked();
  }
  await reviewer.getByRole('button', { name: 'Approve' }).click();
  const decision = reviewer.getByRole('dialog');
  await decision.getByRole('radio', { name: 'Schedule it' }).click();
  await decision.getByLabel(/Publish at/).fill(localMinute(new Date(Date.now() + 2 * 60_000)));
  await decision.getByRole('button', { name: 'Approve' }).click();
  await expect(reviewer.getByText('Scheduled').first()).toBeVisible();

  // The scheduler publishes it once its time comes (it checks every minute).
  await expect
    .poll(
      async () =>
        (
          (await (await owner.get(`/api/v1/admin/resources/${resourceId}`)).json()) as {
            status: string;
          }
        ).status,
      { timeout: 5 * 60_000, intervals: [15_000] }
    )
    .toBe('Published');
  await linkFromEmail(OWNER_EMAIL, `Published: ${TITLE}`);

  // A new learner finds it by search and opens it: a premium note shows its first two pages, with their name on.
  const learner = await newPage(browser);
  await learner.goto(`${WEB}/register`);
  await learner.getByRole('radio', { name: "I'm a learner" }).click();
  await learner.getByLabel(/Your name/).fill('Live Learner Five');
  await learner.getByLabel(/Email address/).fill(LEARNER);
  await learner.getByLabel(/^Password/).fill(PASSWORD);
  await learner.getByRole('checkbox').click();
  await learner.getByRole('button', { name: 'Create account' }).click();
  await expect(learner.getByText('Check your email')).toBeVisible();
  await learner.goto(await linkFromEmail(LEARNER, 'Confirm your email address'));
  await expect(learner.getByText('Your email address is confirmed.')).toBeVisible();
  await learner.goto(`${WEB}/login`);
  await learner.getByLabel(/Email address/).fill(LEARNER);
  await learner.getByLabel(/^Password/).fill(PASSWORD);
  await learner.getByRole('button', { name: 'Sign in' }).click();
  await learner.getByLabel(/Date of birth/).fill('2013-02-01');
  await learner.getByRole('combobox', { name: /Grade/ }).click();
  await learner.getByRole('option', { name: 'Grade 7' }).click();
  await learner.getByRole('checkbox', { name: 'Mathematics' }).click();
  await learner.getByRole('combobox', { name: /County/ }).click();
  await learner.getByRole('option', { name: 'Nairobi City' }).click();
  await learner.getByRole('button', { name: 'Save and continue' }).click();

  await learner.getByRole('link', { name: 'Library' }).click();
  await learner.getByLabel('Search the library').fill(WORD);
  await learner.getByRole('button', { name: 'Search' }).click();
  await learner.getByRole('link', { name: TITLE }).click();
  await expect(learner.getByText("You're seeing a preview")).toBeVisible();
  await expect(learner.getByText(/The first 2 pages/)).toBeVisible();
  await expect(learner.locator(`iframe[title="${TITLE}"]`)).toBeVisible();

  // Direct addresses: the API gives anyone without premium the preview only, refuses altered links and staff routes.
  const anonymous = await request.newContext({ baseURL: API });
  const link = (await (
    await anonymous.get(`/api/v1/library/resources/${resourceId}/file-link`)
  ).json()) as {
    url: string;
    mode: string;
    pages: number;
  };
  expect([link.mode, link.pages]).toEqual(['Preview', 2]);
  const preview = await anonymous.get(link.url);
  expect(preview.status()).toBe(200);
  expect(pageCount(Buffer.from(await preview.body()))).toBe(2);

  const [payload, signature] = link.url.slice('/api/v1/files/resources/'.length).split('.');
  const asked = JSON.parse(Buffer.from(payload!, 'base64url').toString()) as Record<
    string,
    unknown
  >;
  const forged = Buffer.from(JSON.stringify({ ...asked, Mode: 'View', Pages: null })).toString(
    'base64url'
  );
  expect((await anonymous.get(`/api/v1/files/resources/${forged}.${signature}`)).status()).toBe(
    404
  );
  expect((await anonymous.get(`/api/v1/admin/resources/${resourceId}/file-link`)).status()).toBe(
    401
  );
  expect((await anonymous.get(`/api/v1/admin/resources/${resourceId}`)).status()).toBe(401);
  await anonymous.dispose();
});
