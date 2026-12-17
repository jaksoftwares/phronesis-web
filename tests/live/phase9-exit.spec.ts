import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  closeModules,
  DB_CONTAINER,
  emailCount,
  expectEmail,
  expectNotice,
  grant,
  json,
  makeClass,
  makeFamily,
  makeTeacher,
  openModules,
  openWeek,
  signInAs,
  signInAsNewStaff,
  type Person,
} from './people';
import { OWNER_EMAIL, OWNER_PASSWORD, ownerApi, WEB } from './support';

/**
 * Phase 9 exit check (implementation plan, M25–M27): a help request from "Get help" to its rating; a class question
 * asked, answered and hidden; an announcement that respects each person's email choice; and co-authors on a
 * resource. Notices are checked in the notification centre and in the email catcher.
 * Prerequisites are in tests/live/README.md.
 */
const run = Date.now().toString(36);
const MODULES = [
  'registration',
  'teacher-applications',
  'classes',
  'messaging',
  'support',
  'contributions',
];

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD || !process.env.LIVE_OWNER_TOTP_SECRET || !DB_CONTAINER,
  'Needs the owner variables and LIVE_DB_CONTAINER (a throwaway stack).'
);

let owner: APIRequestContext;
let opened: string[] = [];
let learner: Person;
let guardian: Person;
let teacher: Person;

test.beforeAll(async () => {
  test.setTimeout(3 * 60_000);
  owner = await ownerApi();
  opened = await openModules(owner, MODULES);
  ({ learner, guardian } = await makeFamily(`p9-${run}`));
  teacher = await makeTeacher(owner, `p9-${run}`);
});

test.afterAll(async () => {
  await closeModules(owner, opened);
  await owner?.dispose();
});

test('a help request goes from "Get help" to resolved and rated, and internal notes stay internal', async ({
  browser,
}) => {
  const SUBJECT = `Missing payment ${run}`;
  const agentEmail = `live-agent-${run}@phronesis.local`;
  const agent = await signInAsNewStaff(
    owner,
    browser,
    agentEmail,
    `Live Agent ${run}`,
    'support_agent'
  );

  // "Get help" carries the page they were on.
  const g = await signInAs(browser, guardian);
  await g.goto(`${WEB}/account/security`);
  await g.getByRole('link', { name: 'Get help' }).click();
  await expect(g.getByText('/account/security')).toBeVisible();
  await g.getByLabel(/^Subject/).fill(SUBJECT);
  await g.getByLabel(/^Your message/).fill('I paid but my plan has not started.');
  await g.locator('input[type="file"]').setInputFiles({
    name: 'receipt.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    ),
  });
  await g.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(g).toHaveURL(/\/support\/[0-9a-f-]{36}$/);
  const ticketUrl = g.url();
  await expect(g.getByRole('button', { name: 'receipt.png' })).toBeVisible();
  await expectEmail(guardian.email, "We've received your request");
  await expectEmail(agentEmail, 'New support request');

  // The agent takes it, writes a note only staff see, opens the file, and replies.
  await agent.goto(`${WEB}/staff/support`);
  await agent.getByRole('link', { name: new RegExp(SUBJECT) }).click();
  await agent.getByRole('combobox', { name: 'Assigned to' }).click();
  await agent.getByRole('option', { name: `Live Agent ${run}` }).click();
  await expect(agent.getByText('Assigned.', { exact: true })).toBeVisible();
  const download = agent.waitForEvent('download');
  await agent.getByRole('button', { name: 'receipt.png' }).click();
  expect((await download).suggestedFilename()).toBe('receipt.png');
  await agent.getByRole('radio', { name: 'Internal note, for staff only' }).click();
  await agent
    .getByLabel(/^Internal note/)
    .last()
    .fill('Paid to the old till.');
  await agent.getByRole('button', { name: 'Add note' }).click();
  await expect(agent.getByText('Paid to the old till.').first()).toBeVisible();
  await agent.getByRole('radio', { name: 'Reply to the requester' }).click();
  await agent
    .getByLabel(/^Reply/)
    .last()
    .fill('Found it. Your plan starts today.');
  await agent.getByRole('button', { name: 'Send reply' }).click();
  await expect(agent.getByText('Waiting on requester').first()).toBeVisible();

  // The requester is told both ways, sees the reply but never the note, and answers.
  await expectEmail(guardian.email, 'Reply on your request');
  await expectNotice(g, /Reply on your request/);
  await g.goto(ticketUrl);
  await expect(g.getByText('Found it. Your plan starts today.')).toBeVisible();
  await expect(g.getByText('Paid to the old till.')).toHaveCount(0);
  await g.getByLabel(/^Your reply/).fill('It works now, thank you.');
  await g.getByRole('button', { name: 'Send reply' }).click();
  await expect(g.getByText('It works now, thank you.').first()).toBeVisible();

  // Resolved, then rated.
  await agent.reload();
  await agent.getByRole('button', { name: 'Mark resolved' }).click();
  await expect(agent.getByRole('button', { name: 'Reopen' })).toBeVisible();
  await expectEmail(guardian.email, 'is resolved');
  await g.reload();
  await g.getByRole('radio', { name: '5: Excellent' }).click();
  await g.getByRole('button', { name: 'Send rating' }).click();
  await expect(g.getByText(/You rated this help 5 out of 5/)).toBeVisible();

  // Nobody else can open it.
  const id = ticketUrl.split('/').at(-1)!;
  expect((await learner.api.get(`/api/v1/me/support-tickets/${id}`)).status()).toBe(404);
});

test('a class question is answered for the class, and staff can hide it', async ({ browser }) => {
  const TITLE = `Live ratios ${run}`;
  const QUESTION = `Do we need a calculator? ${run}`;
  await openWeek(teacher);
  const classId = await makeClass(teacher, TITLE);
  await grant(owner, learner.id, 'class.session_credits', 1);
  const { starts } = await json<{ starts: string[] }>(
    await learner.api.get(`/api/v1/classes/${classId}/times?days=14`)
  );
  const booking = await json<{ id: string }>(
    await learner.api.post(`/api/v1/classes/${classId}/bookings`, {
      data: { startsAt: starts.at(-1), sessionId: null, forLearnerId: null, note: null },
    })
  );
  await json(await teacher.api.post(`/api/v1/teacher/bookings/${booking.id}/confirm`));

  // From their booking, the learner asks.
  const l = await signInAs(browser, learner);
  await l.goto(`${WEB}/learn/classes/bookings/${booking.id}`);
  await l.getByRole('link', { name: 'Questions and answers' }).click();
  await l.getByLabel(/^Your question/).fill(QUESTION);
  await l.getByRole('button', { name: 'Ask' }).click();
  await expect(l.getByText('Waiting for an answer')).toBeVisible();

  // The teacher is told both ways; opening the notice leads to the question.
  await expectEmail(teacher.email, `New question in ${TITLE}`);
  const t = await signInAs(browser, teacher);
  await expectNotice(t, new RegExp(`New question in ${TITLE}`));
  await t.getByRole('button', { name: new RegExp(`New question in ${TITLE}`) }).click();
  await expect(t).toHaveURL(new RegExp(`/teach/classes/${classId}/questions$`));
  await t.getByRole('button', { name: `Answer ${learner.name}` }).click();
  await t.getByLabel(/^Your answer/).fill('No, only a ruler.');
  await t.getByRole('button', { name: 'Send answer' }).click();
  await expect(t.getByText('No, only a ruler.').first()).toBeVisible();

  await expectEmail(learner.email, `Your question in ${TITLE} was answered`);
  await l.reload();
  await expect(l.getByText('No, only a ruler.')).toBeVisible();

  // A guardian who didn't book isn't in the class.
  const g = await signInAs(browser, guardian);
  await g.goto(`${WEB}/family/classes/${classId}/questions`);
  await expect(g.getByText('You aren’t in this class')).toBeVisible();

  // Staff hide it with a reason; the class no longer sees it, and staff still do.
  const lead = await signInAsNewStaff(
    owner,
    browser,
    `live-lead-${run}@phronesis.local`,
    'Live Lead',
    'safeguarding_lead'
  );
  await lead.goto(`${WEB}/staff/classes/${classId}/questions`);
  await lead.getByRole('button', { name: `Hide question by ${learner.name}` }).click();
  await lead.getByRole('dialog').getByRole('textbox').fill('Live check of hiding');
  await lead.getByRole('dialog').getByRole('button', { name: 'Hide question' }).click();
  await expect(lead.getByText('Live check of hiding')).toBeVisible();
  await l.reload();
  await expect(l.getByText('No questions yet')).toBeVisible();
  await lead.getByRole('button', { name: /^Show question by/ }).click();
  await expect(lead.getByRole('button', { name: /^Hide question by/ })).toBeVisible();
  await l.reload();
  await expect(l.getByText(QUESTION)).toBeVisible();
});

test('an announcement reaches its audience in the app, and by email only for those who want it', async ({
  browser,
}) => {
  const TITLE = `Holiday timetable ${run}`;

  // The learner turns announcement emails off; the guardian leaves the default.
  const l = await signInAs(browser, learner);
  await l.goto(`${WEB}/account/notifications/settings`);
  await expect(l.getByRole('combobox', { name: 'Email for Payments' })).toBeDisabled();
  await l.getByRole('combobox', { name: 'Email for Announcements' }).click();
  await l.getByRole('option', { name: 'No email' }).click();
  await l.getByRole('button', { name: 'Save settings' }).click();
  await expect(l.getByText('Notification settings saved.')).toBeVisible();

  const admin = await signInAsNewStaff(
    owner,
    browser,
    `live-admin-${run}@phronesis.local`,
    'Live Admin',
    'admin'
  );
  await admin.goto(`${WEB}/staff/announcements/new`);
  await admin.getByLabel(/^Title/).fill(TITLE);
  await admin.getByLabel(/^Message/).fill('Classes resume on 5 January.');
  await admin.getByRole('checkbox', { name: 'Learners' }).click();
  await admin.getByRole('checkbox', { name: /^Parents/ }).click();
  await admin.getByRole('button', { name: 'Publish', exact: true }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Publish now' }).click();

  await expectEmail(guardian.email, TITLE, 120_000);
  await expectNotice(l, new RegExp(TITLE));
  await l.getByRole('button', { name: new RegExp(TITLE) }).click();
  await expect(l.getByText('Classes resume on 5 January.')).toBeVisible();
  expect(await emailCount(learner.email, TITLE), 'the learner chose no email').toBe(0);
  // The teacher isn't in the audience.
  const inbox = await json<{ data: { title: string }[] }>(
    await teacher.api.get('/api/v1/me/notifications')
  );
  expect(inbox.data.some((n) => n.title.includes(TITLE))).toBe(false);
});

test('teachers write a resource together: only the lead author invites and sends it for review', async ({
  browser,
}) => {
  const TITLE = `Live cells ${run}`;
  const helper = await makeTeacher(owner, `p9b-${run}`);
  const { id } = await json<{ id: string }>(
    await teacher.api.post('/api/v1/me/resources', {
      data: { type: 'Notes', title: TITLE, description: null },
    })
  );

  const t = await signInAs(browser, teacher);
  await t.goto(`${WEB}/teach/resources/${id}`);
  await t.getByLabel('Add a co-author').fill(learner.email);
  await t.getByRole('button', { name: 'Add co-author' }).click();
  await expect(t.getByText(/must be active Phronesis teachers/)).toBeVisible();
  await t.getByLabel('Add a co-author').fill(helper.email);
  await t.getByRole('button', { name: 'Add co-author' }).click();
  await expect(t.getByRole('button', { name: `Remove ${helper.name}` })).toBeVisible();
  await expect(t.getByRole('button', { name: 'Send for review' })).toBeVisible();

  // The co-author is told, edits the draft, and can't take the lead author's steps.
  await expectEmail(helper.email, `You're a co-author of ${TITLE}`);
  const h = await signInAs(browser, helper);
  await h.goto(`${WEB}/teach/resources`);
  await expect(h.getByText(`led by ${teacher.name}`)).toBeVisible();
  await h.getByRole('link', { name: TITLE }).click();
  await h.getByLabel(/^Description/).fill('Plant and animal cells, side by side.');
  await h.getByRole('button', { name: /^Save/ }).first().click();
  await expect(h.getByRole('list', { name: 'Who changed what' })).toContainText(
    `${helper.name} changed the details`
  );
  await expect(h.getByRole('button', { name: 'Send for review' })).toHaveCount(0);
  await expect(h.getByLabel('Add a co-author')).toHaveCount(0);

  // They leave; what they did stays in the history.
  await h.getByRole('button', { name: 'Leave' }).click();
  await h.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await expect(h).toHaveURL(/\/teach\/resources$/);
  expect((await helper.api.get(`/api/v1/me/resources/${id}`)).status()).toBe(404);
  await t.reload();
  await expect(t.getByRole('list', { name: 'Who changed what' })).toContainText(helper.name);
  await expect(t.getByRole('button', { name: `Remove ${helper.name}` })).toHaveCount(0);
  await teacher.api.post(`/api/v1/me/resources/${id}/archive`);
});
