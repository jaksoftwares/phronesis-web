import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  closeModules,
  DB_CONTAINER,
  expectEmail,
  json,
  makeClass,
  makeFamily,
  makePerson,
  makeTeacher,
  newPage,
  openModules,
  openWeek,
  signIn,
  signInAs,
  signInAsNewStaff,
} from './people';
import { fromBase32, OWNER_EMAIL, OWNER_PASSWORD, ownerApi, totp, WEB } from './support';

/**
 * Phase 10 exit check (implementation plan, Milestone M6): management reads the headline figures from the console;
 * a concern is raised, triaged and actioned with a full audit trail. Also people's data requests, every new staff
 * page, and closing the platform for maintenance. Prerequisites are in tests/live/README.md: it needs a throwaway
 * stack, because it closes the platform and deletes an account.
 */
const run = Date.now().toString(36);
const TITLE = `Live decimals ${run}`;

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD || !process.env.LIVE_OWNER_TOTP_SECRET || !DB_CONTAINER,
  'Needs the owner variables and LIVE_DB_CONTAINER (a throwaway stack).'
);

let owner: APIRequestContext;
let opened: string[] = [];
let console_: Page;

/** The owner in the Staff Console. A code works once, so this may wait for the next one. */
async function ownerInConsole(browser: Browser): Promise<Page> {
  const page = await newPage(browser);
  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(OWNER_EMAIL);
  await page.getByLabel(/^Password/).fill(OWNER_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForTimeout(31_000);
  await page
    .getByLabel(/code/i)
    .first()
    .fill(totp(fromBase32(process.env.LIVE_OWNER_TOTP_SECRET!)));
  await page.getByRole('button', { name: /Continue|Verify|Sign in/ }).click();
  const gate = page.getByRole('heading', { name: "We've updated our terms" });
  await expect(gate.or(page.getByRole('navigation').first()).first()).toBeVisible();
  if (await gate.isVisible()) {
    await page.getByRole('checkbox').first().click();
    await page.getByRole('button', { name: 'Accept and continue' }).click();
    await expect(gate).toHaveCount(0);
  }
  await expect(page).toHaveURL(/\/staff/);
  return page;
}

test.beforeAll(async ({ browser }) => {
  owner = await ownerApi();
  opened = await openModules(owner, [
    'registration',
    'teacher-applications',
    'subjects',
    'library',
    'learning',
    'assessments',
    'plans',
    'exam-store',
    'classes',
    'messaging',
    'support',
  ]);
  console_ = await ownerInConsole(browser);
});

test.afterAll(async () => {
  await owner?.put('/api/v1/admin/maintenance', {
    data: { active: false, message: null, expectedEnd: null },
  });
  await closeModules(owner, opened);
  await owner?.dispose();
});

interface Dashboard {
  sections: { key: string; figures: { key: string; name: string; value: number | null }[] }[];
}
const figures = async () => {
  const day = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  const d = await json<Dashboard>(
    await owner.get(`/api/v1/reports/dashboard?from=${day.slice(0, 8)}01&to=${day}`)
  );
  return new Map(d.sections.flatMap((s) => s.figures.map((f) => [f.key, f] as const)));
};

test('a concern is raised, triaged and actioned, and the audit trail has all of it', async ({
  browser,
}) => {
  const teacher = await makeTeacher(owner, `p10-${run}`);
  await openWeek(teacher);
  const classId = await makeClass(teacher, TITLE);
  const { learner } = await makeFamily(`p10-${run}`);
  const before = Number((await figures()).get('openConcerns')!.value);

  // The learner reports the teacher from the class page, saying someone may be in danger.
  const l = await signInAs(browser, learner);
  await l.goto(`${WEB}/learn/classes/${classId}`);
  await l.getByRole('button', { name: `Report a concern: ${teacher.name}` }).click();
  const report = l.getByRole('dialog');
  await report.getByLabel(/What worries you/).fill(`Asked me for my phone number ${run}`);
  await report.getByLabel('Someone may be in danger now').click();
  await expect(report.getByText(/Call 999/)).toBeVisible();
  await report.getByRole('button', { name: 'Send to staff' }).click();
  await expect(l.getByText(/Thank you for telling us/)).toBeVisible();
  await l.goto(`${WEB}/account/concerns`);
  await expect(l.getByText('Staff are looking into it')).toBeVisible();

  // The dashboard counts it at once.
  expect(Number((await figures()).get('openConcerns')!.value)).toBe(before + 1);

  // A Safeguarding Lead finds it, takes it on, writes it up and stops the teacher teaching.
  const lead = await signInAsNewStaff(
    owner,
    browser,
    `live-lead10-${run}@phronesis.local`,
    `Live Lead ${run}`,
    'safeguarding_lead'
  );
  await lead.goto(`${WEB}/staff/concerns`);
  await lead
    .getByRole('link', { name: new RegExp(teacher.name) })
    .first()
    .click();
  await expect(lead.getByText(`Asked me for my phone number ${run}`)).toBeVisible();
  await expect(lead.getByRole('button', { name: 'Severity: Urgent' })).toBeVisible();
  await lead.getByRole('button', { name: 'Take this on' }).click();
  await expect(lead.getByText('It’s yours now.')).toBeVisible();
  await lead.getByLabel(/Add a note/).fill('Spoke to the learner and their guardian.');
  await lead.getByRole('button', { name: 'Add note' }).click();
  await expect(
    lead.getByRole('list', { name: 'Record' }).getByText('Spoke to the learner and their guardian.')
  ).toBeVisible();
  await lead.getByRole('button', { name: 'Add a restriction' }).click();
  const restrict = lead.getByRole('dialog');
  await restrict.getByRole('combobox').click();
  await lead.getByRole('option', { name: 'Teaching classes' }).click();
  await restrict.getByLabel(/^Why/).fill('While we look into a report.');
  await restrict.getByRole('button', { name: 'Restrict', exact: true }).click();
  await expect(lead.getByText('Restrictions on this person')).toBeVisible();
  const concernUrl = lead.url();

  // The teacher is told, and can't put a new class on offer. They are not told who reported them.
  const t = await signInAs(browser, teacher);
  await t.goto(`${WEB}/account/restrictions`);
  await expect(t.getByText('You can’t teach live classes')).toBeVisible();
  await expect(t.getByText('While we look into a report.')).toBeVisible();
  expect(await t.locator('body').innerText()).not.toContain(learner.name);
  const { id: draftId } = await json<{ id: string }>(
    await teacher.api.post('/api/v1/teacher/classes', {
      data: {
        title: `Not allowed ${run}`,
        grade: 7,
        subjectCode: 'mathematics',
        durationMinutes: 60,
      },
    })
  );
  const refused = await teacher.api.post(`/api/v1/teacher/classes/${draftId}/publish`);
  expect(refused.ok(), 'a restricted teacher offers no new class').toBe(false);

  // Closed with an outcome; the learner sees only that it is closed.
  await lead
    .getByRole('button', { name: /^Close/ })
    .first()
    .click();
  const close = lead.getByRole('dialog');
  await close.getByRole('radio', { name: 'Action taken' }).click();
  await close.getByLabel(/What you found and did/).fill('Founded. Teaching stopped.');
  await close.getByRole('button', { name: /Close/ }).last().click();
  await expect(lead.getByText(/Action taken,/)).toBeVisible();
  await l.reload();
  await expect(l.getByText('Closed', { exact: true })).toBeVisible();
  expect(await l.locator('body').innerText()).not.toContain('Founded');
  expect(Number((await figures()).get('openConcerns')!.value)).toBe(before);

  // The audit trail holds every step, by whom.
  await console_.goto(
    `${WEB}/staff/audit?type=Concern&record=${new URL(concernUrl).pathname.split('/').at(-1)}`
  );
  const table = console_.getByRole('table', { name: 'Audit trail' });
  for (const step of [
    'Concern raised',
    'Concern assigned',
    'Note added to a concern',
    'Concern closed',
  ])
    await expect(table.getByRole('link', { name: step })).toBeVisible();
  await expect(table.getByText(learner.name)).toBeVisible();
  await table.getByRole('link', { name: 'Concern closed' }).click();
  await expect(console_.getByRole('heading', { name: 'Concern closed' })).toBeVisible();
  await expect(console_.getByRole('link', { name: `Live Lead ${run}` })).toBeVisible();

  // So does the teacher's own history.
  await console_.goto(`${WEB}/staff/users/${teacher.id}`);
  await console_.getByRole('button', { name: `History of ${teacher.name}` }).click();
  await expect(console_.getByRole('dialog').getByText('Restriction put on a person')).toBeVisible();
});

test('management reads the headline figures, and every new staff page works', async () => {
  const problems: string[] = [];
  console_.on('pageerror', (e) => problems.push(`${console_.url()}: ${e.message}`));
  console_.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${console_.url()}: ${m.text()}`);
  });
  console_.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${console_.url()}: ${r.status()} ${r.url()}`);
  });

  await console_.goto(`${WEB}/staff`);
  await expect(console_.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  const shown = (await figures()).values();
  const text = await console_.getByRole('main').innerText();
  for (const f of shown) expect.soft(text, `the dashboard shows ${f.name}`).toContain(f.name);

  const pages = [
    '/staff',
    '/staff/reports',
    ...[
      'learners',
      'teachers',
      'content',
      'assessments',
      'classes',
      'subscriptions',
      'payments',
      'counties',
      'coverage',
      'service-levels',
      'exports',
    ].map((r) => `/staff/reports/${r}`),
    '/staff/concerns',
    '/staff/restrictions',
    '/staff/takedowns',
    '/staff/privacy',
    '/staff/audit',
    '/staff/settings',
    '/staff/organisation',
    '/staff/features',
    '/staff/retention',
    '/staff/notices',
    '/staff/notices/privacy.copy_ready',
    '/staff/maintenance',
  ];
  for (const path of pages) {
    await console_.goto(`${WEB}${path}`);
    await expect
      .soft(console_.getByRole('heading', { level: 1 }), path)
      .toBeVisible({ timeout: 20_000 });
    await console_.waitForLoadState('networkidle');
    await expect.soft(console_.getByText("This didn't load"), path).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page: console_ })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect
      .soft(
        violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`),
        path
      )
      .toEqual([]);

    // Nothing may push a phone's screen sideways.
    await console_.setViewportSize({ width: 360, height: 740 });
    const wide = await console_.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect.soft(wide, `${path} fits a phone`).toBeLessThanOrEqual(0);
    await console_.setViewportSize({ width: 1400, height: 1000 });
  }
  expect(problems).toEqual([]);

  // A report downloads as a file.
  await console_.goto(`${WEB}/staff/reports/learners`);
  const saved = console_.waitForEvent('download');
  await console_
    .getByRole('button', { name: /Download/ })
    .first()
    .click();
  expect((await saved).suggestedFilename()).toMatch(/\.csv$/);
});

test('people get a copy of their data, and an account is deleted after approval', async ({
  browser,
}) => {
  const person = await makePerson(
    'Guardian',
    `live-leaving-${run}@phronesis.local`,
    `Live Leaving ${run}`
  );
  await json(
    await person.api.put('/api/v1/me/guardian-profile', {
      data: { countyCode: 32, phoneNumber: '0711000999' },
    })
  );
  const p = await signInAs(browser, person);
  await p.goto(`${WEB}/account/privacy`);
  await p.getByRole('button', { name: 'Ask for a copy' }).click();
  const download = p.getByRole('button', { name: /^Download/ });
  await expect(download).toBeVisible({ timeout: 90_000 });
  const file = p.waitForEvent('download');
  await download.click();
  expect((await file).suggestedFilename()).toMatch(/\.zip$/);

  await p.getByRole('button', { name: 'Ask to delete an account' }).click();
  await p.getByRole('dialog').getByRole('textbox').fill('Moving abroad.');
  await p.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
  await expect(p.getByRole('button', { name: 'Take this request back' })).toBeVisible();

  await console_.goto(`${WEB}/staff/privacy`);
  await console_.getByRole('link', { name: new RegExp(person.name) }).click();
  await expect(console_.getByText('Moving abroad.')).toBeVisible();
  await console_.getByRole('button', { name: 'Approve deletion' }).click();
  await console_.getByRole('button', { name: 'Delete the account' }).click();
  await expect(console_.getByText('Finished', { exact: true })).toBeVisible({ timeout: 120_000 });

  const gone = await newPage(browser);
  await signIn(gone, person.email);
  await expect(gone.getByRole('alert').first()).toBeVisible();
  await expect(gone).toHaveURL(/\/login/);
});

test('settings, notice wording and features change, and maintenance closes and opens Phronesis', async ({
  browser,
}) => {
  const c = console_;

  // A setting changes and goes back.
  await c.goto(`${WEB}/staff/settings`);
  const invoiceDays = c.getByRole('spinbutton', { name: 'Time to pay an invoice' });
  await invoiceDays.fill('5');
  await c.getByRole('button', { name: 'Save Time to pay an invoice' }).click();
  await c.getByRole('button', { name: /^Put Time to pay an invoice back/ }).click();
  await expect(invoiceDays).toHaveValue('3');

  // The organisation's details: a wrong phone number is refused in words, a right one is saved.
  await c.goto(`${WEB}/staff/organisation`);
  const saveOrganisation = async () => {
    await c.getByRole('button', { name: 'Save details' }).click();
    await c.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  };
  await c.getByLabel(/Contact phone/).fill('12');
  await saveOrganisation();
  await expect(c.getByText(/Enter a Kenyan mobile number/)).toBeVisible();
  await c.getByLabel(/Contact phone/).fill('0711000777');
  await saveOrganisation();
  await expect(c.getByText('Organisation details saved')).toBeVisible();

  // New wording is used by the next notice, then the supplied wording comes back.
  await c.goto(`${WEB}/staff/notices/privacy.copy_ready`);
  const title = `Your data is ready ${run}`;
  await c.getByLabel(/^Title/).fill(title);
  await c.getByRole('button', { name: 'Preview' }).click();
  await expect(c.getByText('With made-up details. Nothing was sent.')).toBeVisible();
  await c.getByRole('button', { name: 'Save wording' }).click();
  const back = c.getByRole('button', { name: 'Go back to the supplied wording' });
  await expect(back).toBeVisible();
  const person = await makePerson(
    'Guardian',
    `live-words-${run}@phronesis.local`,
    `Live Words ${run}`
  );
  await json(
    await person.api.put('/api/v1/me/guardian-profile', {
      data: { countyCode: 32, phoneNumber: '0711000666' },
    })
  );
  expect((await person.api.post('/api/v1/me/data-requests/copy')).ok()).toBe(true);
  await expectEmail(person.email, title, 90_000);
  await back.click();
  await c.getByRole('button', { name: 'Go back to it' }).click();
  await expect(back).toHaveCount(0);

  // Turning a feature off takes it out of the console's own navigation.
  await c.goto(`${WEB}/staff/features`);
  await expect(c.getByRole('link', { name: 'Support', exact: true }).first()).toBeVisible();
  await c.getByRole('switch', { name: 'Help desk' }).click();
  await c.getByRole('button', { name: 'Turn it off' }).click();
  await expect(c.getByRole('switch', { name: 'Help desk' })).not.toBeChecked();
  await expect(c.getByRole('link', { name: 'Support', exact: true })).toHaveCount(0);

  // Closing: someone in the middle of writing keeps their words and sees the message.
  const p = await signInAs(browser, person);
  await p.goto(`${WEB}/account/privacy`);
  await p.getByRole('button', { name: 'Ask to delete an account' }).click();
  await p.getByRole('dialog').getByRole('textbox').fill('Half a sentence');
  await c.goto(`${WEB}/staff/maintenance`);
  await c.getByLabel(/What people are told/).fill(`Moving to a bigger server ${run}.`);
  await c.getByRole('button', { name: 'Close for maintenance' }).click();
  await c.getByRole('button', { name: 'Close it now' }).click();
  await expect(c.getByText('Phronesis is closed for maintenance').first()).toBeVisible();
  await p.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
  const notice = p.getByRole('dialog', { name: "We'll be back soon" });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(`Moving to a bigger server ${run}.`);

  // A visitor sees it on a public page, and staff can still reach the sign-in page.
  const visitor = await newPage(browser, { width: 360, height: 740 });
  await visitor.goto(`${WEB}/exams`);
  await expect(visitor.getByRole('dialog', { name: "We'll be back soon" })).toBeVisible();
  await visitor.getByRole('link', { name: 'Staff sign in' }).click();
  await expect(visitor.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  await expect(visitor.getByRole('dialog')).toHaveCount(0);

  // The owner still works, and opens it again.
  await c.goto(`${WEB}/staff/settings`);
  await expect(invoiceDays).toBeVisible();
  await c.getByRole('link', { name: 'Open it again' }).click();
  await c.getByRole('button', { name: 'Open Phronesis again' }).click();
  await c.getByRole('button', { name: 'Open it', exact: true }).click();
  await expect(c.getByRole('button', { name: 'Close for maintenance' })).toBeVisible();
  await notice.getByRole('button', { name: 'Check now' }).click();
  await expect(notice).toHaveCount(0);
  await expect(p.getByRole('dialog').getByRole('textbox')).toHaveValue('Half a sentence');
});
