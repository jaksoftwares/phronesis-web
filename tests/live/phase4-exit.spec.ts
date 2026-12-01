import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
import { workbook } from './xlsx';

/**
 * Phase 4 exit check (implementation plan): a content manager imports and edits the taxonomy without
 * developer help, learners browse grade → subject → topic, and taxonomy changes are recorded. Runs on a real
 * stack. It uses one subject of its own, live_check, offered in Grade 7, and archives it again at the end, so
 * learners never see it. Prerequisites are in tests/live/README.md.
 */
const run = Date.now();
const SUBJECT = 'live_check';
const SUBJECT_NAME = 'Live check (test data)';
const LEARNER = `live-learner4-${run}@phronesis.local`;
const PASSWORD = 'a live journey sentence';

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD || !process.env.LIVE_OWNER_TOTP_SECRET,
  'Set LIVE_OWNER_EMAIL, LIVE_OWNER_PASSWORD and LIVE_OWNER_TOTP_SECRET (a Super Admin with two-step).'
);

/** A code from a 30-second window not used yet (codes can't be reused). */
async function freshCode(): Promise<string> {
  const wait = 31 - (Math.floor(Date.now() / 1000) % 30);
  await new Promise((r) => setTimeout(r, wait * 1000));
  return totp(fromBase32(process.env.LIVE_OWNER_TOTP_SECRET!));
}

function curriculumFile(): string {
  const header = [
    'Grade',
    'Subject code',
    'Subject',
    'Strand no.',
    'Strand',
    'Sub-strand no.',
    'Sub-strand',
    'Lessons',
    'Prerequisites',
    'Learning outcome',
    'Source',
  ];
  const row = (sub: string, subName: string, outcome: string, prereq = '') => [
    '7',
    SUBJECT,
    SUBJECT_NAME,
    '1.0',
    `Live run ${run}`,
    sub,
    subName,
    '2',
    prereq,
    outcome,
    'Phronesis live check',
  ];
  const path = join(mkdtempSync(join(tmpdir(), 'phronesis-live-')), 'live-check.xlsx');
  writeFileSync(
    path,
    workbook('Curriculum', [
      header,
      row('1.1', 'Checking the import', `confirm the import of run ${run}`),
      row('1.2', 'Checking the browser', 'find this subject in the subject browser', '7:1.1'),
    ])
  );
  return path;
}

let owner: APIRequestContext;
const opened: string[] = [];

test.beforeAll(async () => {
  owner = await ownerApi();
  const flags = (await (await owner.get('/api/v1/admin/feature-flags')).json()) as {
    key: string;
    enabled: boolean;
  }[];
  for (const key of ['registration', 'subjects']) {
    if (!flags.find((f) => f.key === key)?.enabled) {
      expect(
        (await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: true } })).ok()
      ).toBe(true);
      opened.push(key);
    }
  }
});

test.afterAll(async () => {
  // The test subject is archived again, so learners never see it.
  await owner.patch(`/api/v1/admin/curriculum/subjects/${SUBJECT}`, {
    data: { name: null, archived: true },
  });
  for (const key of opened) {
    await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: false } });
  }
  await owner?.dispose();
});

async function signInAsOwner(page: Page) {
  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(OWNER_EMAIL);
  await page.getByLabel(/^Password/).fill(OWNER_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('6-digit code').fill(await freshCode());
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL(/\/staff/);
}

test('a content manager imports and edits the curriculum, and a learner browses it', async ({
  browser,
}) => {
  test.setTimeout(5 * 60_000);

  // Import, previewed first, then applied with the approver's name.
  const manager = await (
    await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  ).newPage();
  await signInAsOwner(manager);
  await manager.getByRole('link', { name: 'Curriculum' }).click();
  await manager.getByRole('link', { name: 'Import and export' }).click();
  await manager.locator('input[type="file"]').setInputFiles(curriculumFile());
  await manager.getByRole('button', { name: 'Check the file' }).click();
  await expect(manager.getByText('Nothing has been saved yet.', { exact: false })).toBeVisible();
  await expect(manager.getByRole('list', { name: 'Problems' })).toHaveCount(0);
  await manager.getByLabel(/^Approved by/).fill('Live check (Phronesis academic lead)');
  await manager.getByRole('button', { name: 'Apply these changes' }).click();
  await expect(manager.getByText(/Applied as version \d+\./)).toBeVisible();
  await expect(
    manager
      .getByRole('list', { name: 'Curriculum versions' })
      .getByText(/Approved by Live check \(Phronesis academic lead\)/)
      .first()
  ).toBeVisible();

  // An edit in the outline editor.
  await manager.goto(`${WEB}/staff/curriculum/7/${SUBJECT}`);
  await manager.getByRole('button', { name: 'Change sub-strand 1.2' }).click();
  await manager.getByRole('dialog').getByLabel(/^Name/).fill('Finding it in the browser');
  await manager.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(manager.getByText('1.2 Finding it in the browser')).toBeVisible();

  // A learner finds it: grade → subject → strands and sub-strands.
  const learner = await (await browser.newContext()).newPage();
  await learner.goto(`${WEB}/register`);
  await learner.getByRole('radio', { name: "I'm a learner" }).click();
  await learner.getByLabel(/Your name/).fill('Live Learner');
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
  await learner.getByRole('checkbox', { name: 'English' }).click();
  await learner.getByRole('combobox', { name: /County/ }).click();
  await learner.getByRole('option', { name: 'Nairobi City' }).click();
  await learner.getByRole('button', { name: 'Save and continue' }).click();

  await learner.getByRole('link', { name: 'Subjects' }).click();
  await expect(
    learner.getByRole('region', { name: 'Your subjects' }).getByRole('link', { name: 'English' })
  ).toBeVisible();
  await learner.getByRole('link', { name: SUBJECT_NAME }).click();
  await expect(
    learner.getByRole('heading', { level: 1, name: `${SUBJECT_NAME}, Grade 7` })
  ).toBeVisible();
  await expect(learner.getByText(`1.0 Live run ${run}`)).toBeVisible();
  await expect(learner.getByText('1.2 Finding it in the browser')).toBeVisible();
  await expect(
    learner.getByText('About 2 lessons · Builds on 1.1 Checking the import')
  ).toBeVisible();
  await expect(learner.getByText(`confirm the import of run ${run}`)).toBeVisible();
});
