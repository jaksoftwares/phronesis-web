import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  closeModules,
  DB_CONTAINER,
  expectEmail,
  grant,
  json,
  makeClass,
  makeFamily,
  makeTeacher,
  moveClassTo,
  openModules,
  openWeek,
  signInAs,
} from './people';
import { OWNER_EMAIL, OWNER_PASSWORD, ownerApi, WEB } from './support';

/**
 * Phase 8 exit check (implementation plan, Milestone M5): a learner with credits books a one-to-one class; the
 * teacher confirms and adds the Meet link; the reminder goes out; both join through the platform; the teacher marks
 * attendance; the learner leaves feedback; the credit is used and the earning recorded. Times can't be waited for,
 * so the run moves its own class in the database of a throwaway stack. Prerequisites are in tests/live/README.md.
 */
const run = Date.now().toString(36);
const TITLE = `Live fractions ${run}`;
const MEET = 'https://meet.google.com/abc-defg-hij';

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD || !process.env.LIVE_OWNER_TOTP_SECRET || !DB_CONTAINER,
  'Needs the owner variables and LIVE_DB_CONTAINER (a throwaway stack).'
);

let owner: APIRequestContext;
let opened: string[] = [];

test.beforeAll(async () => {
  owner = await ownerApi();
  opened = await openModules(owner, [
    'registration',
    'teacher-applications',
    'classes',
    'messaging',
  ]);
  await json(
    await owner.put('/api/v1/admin/earnings/rates', {
      data: {
        oneToOnePerHour: 1000,
        groupPerHour: 1000,
        groupPerLearnerHour: 100,
        platformFeePercent: 20,
      },
    })
  );
});

test.afterAll(async () => {
  await closeModules(owner, opened);
  await owner?.dispose();
});

test('a learner books a one-to-one class, joins it, rates it, and the teacher earns from it', async ({
  browser,
}) => {
  const teacher = await makeTeacher(owner, `p8-${run}`);
  await openWeek(teacher);
  const classId = await makeClass(teacher, TITLE);
  const { learner } = await makeFamily(`p8-${run}`);
  await grant(owner, learner.id, 'class.session_credits', 1);
  const credits = async () =>
    (
      await json<{ key: string; remaining: number }[]>(
        await owner.get(`/api/v1/admin/users/${learner.id}/entitlements`)
      )
    )
      .filter((e) => e.key === 'class.session_credits')
      .reduce((sum, e) => sum + Number(e.remaining), 0);
  expect(await credits()).toBe(1);

  // The learner finds the class and asks for a time.
  const l = await signInAs(browser, learner);
  await l.goto(`${WEB}/learn/classes`);
  await l.getByRole('link', { name: TITLE }).click();
  await l.getByRole('radiogroup', { name: 'Start time' }).getByRole('radio').last().click();
  await l.getByLabel(/Note for the teacher/).fill('Unlike denominators, please.');
  await l.getByRole('button', { name: 'Request this time' }).click();
  await expect(l).toHaveURL(/\/learn\/classes\/bookings\/[0-9a-f-]{36}$/);
  const bookingUrl = l.url();
  await expect(l.getByRole('link', { name: 'Questions and answers' })).toHaveCount(0);
  await expectEmail(teacher.email, `Class request: ${TITLE}`);
  expect(await credits(), 'a request uses no credit').toBe(1);

  // The teacher confirms, which uses the credit, and adds the Meet link.
  const t = await signInAs(browser, teacher);
  await t.goto(`${WEB}/teach/classes/bookings`);
  await expect(t.getByText('Unlike denominators, please.')).toBeVisible();
  await t.getByRole('button', { name: 'Confirm' }).click();
  await expect(t.getByText(/^Confirmed\./).first()).toBeVisible();
  await expectEmail(learner.email, `Class confirmed: ${TITLE}`);
  expect(await credits(), 'confirming uses the credit').toBe(0);

  const bookingId = bookingUrl.split('/').at(-1)!;
  const booking = (
    await json<{ id: string; sessionId: string }[]>(
      await learner.api.get('/api/v1/me/class-bookings')
    )
  ).find((b) => b.id === bookingId)!;
  await t.goto(`${WEB}/teach/classes/sessions/${booking.sessionId}`);
  await t.getByLabel('Meet link').fill(MEET);
  await t.getByRole('button', { name: 'Save link' }).click();
  await expect(t.getByRole('link', { name: MEET })).toBeVisible();
  await expectEmail(learner.email, `Joining link ready: ${TITLE}`);
  await l.reload();
  await expect(l.getByText(/You can join from/)).toBeVisible();

  // Ten minutes before the start: the reminder goes out by itself and joining opens for both.
  moveClassTo(booking.sessionId, 10);
  await expectEmail(learner.email, `Reminder: ${TITLE}`, 120_000);
  await expectEmail(teacher.email, `Reminder: ${TITLE}`);
  await l.reload();
  const learnerTab = l.waitForEvent('popup');
  await l.getByRole('button', { name: 'Join class' }).click();
  await expect(await learnerTab).toHaveURL(MEET);
  await t.reload();
  const teacherTab = t.waitForEvent('popup');
  await t.getByRole('button', { name: 'Start class' }).click();
  await expect(await teacherTab).toHaveURL(MEET);

  // Once it has started the teacher marks attendance and writes notes.
  moveClassTo(booking.sessionId, -20);
  await t.reload();
  await expect(t.getByText(/^Joined /)).toBeVisible();
  await t.getByRole('combobox', { name: `Attendance for ${learner.name}` }).click();
  await t.getByRole('option', { name: 'Present' }).click();
  await t.getByRole('button', { name: /Save attendance/ }).click();
  await expect(t.getByText('Attendance saved.')).toBeVisible();
  await t.getByLabel(/^Notes/).fill('Practise page 12.');
  await t.getByRole('button', { name: 'Save notes' }).click();
  await expect(t.getByText(/Notes saved/)).toBeVisible();

  // The learner sees the notes and rates the class; the teacher sees the rating.
  await l.reload();
  await expect(l.getByText('Practise page 12.')).toBeVisible();
  await l.getByRole('radio', { name: '5: Excellent' }).click();
  await l.getByLabel(/^Comment/).fill('Clear and patient.');
  await l.getByRole('button', { name: 'Send feedback' }).click();
  await expect(l.getByText('Rated 5 of 5.')).toBeVisible();
  await t.reload();
  await expect(t.getByText(/Rated 5 of 5/)).toBeVisible();

  // The credit stays used, and the teacher's hour is owed to them: KES 1,000 less 20%.
  expect(await credits()).toBe(0);
  await t.goto(`${WEB}/teach/earnings`);
  await expect(t.getByText(TITLE)).toBeVisible();
  const earnings = await json<{ owed: number; lines: { title: string; net: number }[] }>(
    await teacher.api.get('/api/v1/teacher/earnings')
  );
  expect(Number(earnings.owed)).toBe(800);

  await teacher.api.post(`/api/v1/teacher/classes/${classId}/archive`);
});
