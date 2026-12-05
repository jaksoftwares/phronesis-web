import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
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
 * Phase 6 exit check (implementation plan, M15–M17): a learner takes a timed assessment on a phone-sized screen;
 * the objective question is marked automatically; the written answer is marked by hand; the learner and their
 * linked guardian then see the result. Marking is done by an Academic Reviewer, not a teacher: until teachers
 * mark (D-032) reviewers hold assessments.grade. Runs on a real stack; the owner builds the test through the API
 * and a reviewer invited for the run approves it in the browser. The test is withdrawn at the end.
 * Prerequisites are in tests/live/README.md.
 */
const run = Date.now();
/** A made-up word only this run's test contains, so searches find exactly it. */
const WORD = `zq${run.toString(36).replace(/[0-9]/g, (d) => 'abcdefghij'[Number(d)]!)}`;
const TITLE = `Live check test ${WORD}`;
const ESSAY = `Explain why ice floats on water (${WORD}).`;
const REVIEWER = `live-reviewer6-${run}@phronesis.local`;
const LEARNER = `live-learner6-${run}@phronesis.local`;
const GUARDIAN = `live-guardian6-${run}@phronesis.local`;
const LEARNER_NAME = 'Live Learner Six';
const PASSWORD = 'a live journey sentence';
const PHONE = { width: 360, height: 740 };

test.skip(
  !OWNER_EMAIL || !OWNER_PASSWORD || !process.env.LIVE_OWNER_TOTP_SECRET,
  'Set LIVE_OWNER_EMAIL, LIVE_OWNER_PASSWORD and LIVE_OWNER_TOTP_SECRET (a Super Admin with two-step).'
);

let owner: APIRequestContext;
let resourceId: string | null = null;
const questionIds: string[] = [];
const opened: string[] = [];

test.beforeAll(async () => {
  owner = await ownerApi();
  const flags = (await (await owner.get('/api/v1/admin/feature-flags')).json()) as {
    key: string;
    enabled: boolean;
  }[];
  for (const key of ['registration', 'library', 'learning', 'assessments']) {
    if (!flags.find((f) => f.key === key)?.enabled) {
      expect(
        (await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: true } })).ok()
      ).toBe(true);
      opened.push(key);
    }
  }
});

test.afterAll(async () => {
  // The test and its questions are withdrawn, so learners never see them again.
  if (resourceId) await owner.post(`/api/v1/admin/resources/${resourceId}/archive`);
  for (const id of questionIds) await owner.post(`/api/v1/admin/questions/${id}/archive`);
  for (const key of opened)
    await owner.put(`/api/v1/admin/feature-flags/${key}`, { data: { enabled: false } });
  await owner?.dispose();
});

async function newPage(browser: Browser, viewport = { width: 1400, height: 1000 }): Promise<Page> {
  return (await browser.newContext({ viewport })).newPage();
}

async function json<T>(response: Awaited<ReturnType<APIRequestContext['post']>>): Promise<T> {
  expect(response.ok(), `${response.url()} answered ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

/** A timed test with one multiple-choice question (2 marks) and one written answer (3 marks), sent for review. */
async function buildTest() {
  const choice = await json<{ id: string }>(
    await owner.post('/api/v1/admin/questions', {
      data: {
        type: 'MultipleChoice',
        stem: `Which is denser, ice or liquid water? (${WORD})`,
        marks: 2,
        difficulty: 'Easy',
        explanation: 'Water expands as it freezes, so ice is less dense.',
        gradingGuide: null,
        options: [
          { text: 'Liquid water', correct: true },
          { text: 'Ice', correct: false },
        ],
        trueAnswer: null,
        acceptedAnswers: null,
        pairs: null,
        order: null,
      },
    })
  );
  const essay = await json<{ id: string }>(
    await owner.post('/api/v1/admin/questions', {
      data: {
        type: 'LongAnswer',
        stem: ESSAY,
        marks: 3,
        difficulty: 'Medium',
        explanation: null,
        gradingGuide: '1 mark each: expands on freezing; lower density; so it floats.',
        options: null,
        trueAnswer: null,
        acceptedAnswers: null,
        pairs: null,
        order: null,
      },
    })
  );
  questionIds.push(choice.id, essay.id);

  const assessment = await json<{ id: string; resourceId: string }>(
    await owner.post('/api/v1/admin/assessments', {
      data: { kind: 'TimedTest', title: TITLE, description: `Live check ${WORD}.` },
    })
  );
  resourceId = assessment.resourceId;
  await json(
    await owner.put(`/api/v1/admin/assessments/${assessment.id}/questions`, {
      data: { questions: [choice.id, essay.id] },
    })
  );
  await json(
    await owner.put(`/api/v1/admin/assessments/${assessment.id}/settings`, {
      data: {
        timeLimitMinutes: 10,
        maxAttempts: 1,
        opensAt: null,
        closesAt: null,
        answerRelease: 'AfterSubmit',
        shuffleQuestions: false,
        shuffleOptions: false,
        instructions: 'Answer both questions.',
      },
    })
  );
  await json(
    await owner.put(`/api/v1/admin/resources/${resourceId}/classification`, {
      data: { grades: [7], subjects: ['mathematics'], topics: [] },
    })
  );
  await json(await owner.post(`/api/v1/admin/resources/${resourceId}/submit`, { data: {} }));
}

/** An Academic Reviewer invited for the run: accepts, sets up two-step, and reaches the console. */
async function signInAsNewReviewer(page: Page) {
  const invited = await owner.post('/api/v1/admin/staff/invitations', {
    data: { email: REVIEWER, displayName: 'Live Reviewer Six', roles: ['academic_reviewer'] },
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
  const gate = page.getByRole('heading', { name: "We've updated our terms" });
  const home = page.getByRole('link', { name: 'Content review' });
  await expect(gate.or(home).first()).toBeVisible();
  if (await gate.isVisible()) {
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Accept and continue' }).click();
  }
  await expect(home).toBeVisible();
}

async function register(page: Page, email: string, name: string, type: string) {
  await page.goto(`${WEB}/register`);
  await page.getByLabel(/Your name/).fill(name);
  await page.getByLabel(/Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('radio', { name: type }).click();
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await page.goto(await linkFromEmail(email, 'Confirm your email address'));
  await expect(page.getByText('Your email address is confirmed.')).toBeVisible();
  await page.goto(`${WEB}/login`);
  await page.getByLabel(/Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('a learner takes a timed test on a phone, it is marked, and they and their guardian see the result', async ({
  browser,
}) => {
  test.setTimeout(10 * 60_000);
  await buildTest();

  // The reviewer confirms the checks against the frozen questions and publishes it now (D-031).
  const reviewer = await newPage(browser);
  await signInAsNewReviewer(reviewer);
  await reviewer.goto(`${WEB}/staff/content-review`);
  await reviewer.getByRole('link', { name: TITLE }).click();
  await reviewer.getByRole('button', { name: 'Take this review' }).click();
  await expect(reviewer.getByText(ESSAY)).toBeVisible();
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
  await reviewer.getByRole('dialog').getByRole('radio', { name: 'Publish it now' }).click();
  await reviewer.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(reviewer.getByText('Published').first()).toBeVisible();
  // A free sample, so the learner needs no plan (plans arrive in Phase 7).
  await json(
    await owner.put(`/api/v1/admin/resources/${resourceId}/access`, {
      data: { access: 'Free', previewPages: null },
    })
  );

  // A guardian registers, the learner registers on a phone, and they link (a minor needs a guardian).
  const guardian = await newPage(browser);
  await register(guardian, GUARDIAN, 'Live Guardian Six', "I'm a parent or guardian");
  await guardian.getByRole('combobox', { name: /County/ }).click();
  await guardian.getByRole('option', { name: 'Nakuru' }).click();
  await guardian.getByLabel(/Mobile number/).fill('0711 000 666');
  await guardian.getByRole('button', { name: 'Save and continue' }).click();
  await expect(guardian).toHaveURL(/\/family$/);

  const learner = await newPage(browser, PHONE);
  await register(learner, LEARNER, LEARNER_NAME, "I'm a learner");
  await learner.getByLabel(/Date of birth/).fill('2013-02-01');
  await learner.getByRole('combobox', { name: /Grade/ }).click();
  await learner.getByRole('option', { name: 'Grade 7' }).click();
  await learner.getByRole('checkbox', { name: 'Mathematics' }).click();
  await learner.getByRole('combobox', { name: /County/ }).click();
  await learner.getByRole('option', { name: 'Nakuru' }).click();
  await learner.getByRole('button', { name: 'Save and continue' }).click();

  await guardian.getByRole('button', { name: 'Link a learner' }).first().click();
  const invite = guardian.getByRole('dialog');
  await invite.getByLabel(/email address/).fill(LEARNER);
  await invite.getByRole('combobox', { name: /You are their/ }).click();
  await guardian.getByRole('option', { name: 'Mother' }).click();
  await invite.getByRole('checkbox', { name: /I consent/ }).click();
  await invite.getByRole('button', { name: 'Send invitation' }).click();
  await learner.goto(await linkFromEmail(LEARNER, 'wants to link to your Phronesis account'));
  await learner.getByRole('button', { name: 'Accept and link' }).click();
  await expect(learner.getByText("You're linked")).toBeVisible();

  // On the phone: find the test, start it against the clock, answer both questions and hand in.
  await learner.goto(`${WEB}/learn/library`);
  await learner.getByLabel('Search the library').fill(WORD);
  await learner.getByRole('button', { name: 'Search' }).click();
  await learner.getByRole('link', { name: TITLE }).click();
  await expect(learner.getByText('The clock starts when you begin')).toBeVisible();
  await learner.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(learner).toHaveURL(/\/learn\/attempts\/[0-9a-f-]{36}$/);
  const attemptUrl = learner.url();
  await expect(learner.getByRole('timer', { name: 'Time left' })).toBeVisible();

  await learner
    .getByRole('radiogroup', { name: 'Answer to question 1' })
    .getByRole('radio', { name: 'Liquid water' })
    .click();
  await learner.getByRole('button', { name: /Next/ }).click();
  await learner
    .getByRole('textbox', { name: 'Answer to question 2' })
    .fill('Water expands when it freezes, so ice is less dense and floats.');
  // Answers save as they go; the hand-in confirms what was saved.
  await expect(learner.getByRole('button', { name: 'Question 2, answered' })).toBeVisible();
  await learner.getByRole('button', { name: 'Hand in' }).click();
  await learner.getByRole('dialog').getByRole('button', { name: 'Hand in' }).click();
  await expect(learner.getByText(/Some answers are marked by hand/)).toBeVisible();
  await expect(learner.getByText('Being marked').first()).toBeVisible();
  // No horizontal scrolling on the phone.
  expect(await learner.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    PHONE.width
  );

  // The reviewer marks the written answer from the Marking queue: 2 of 3, with feedback.
  await reviewer.goto(`${WEB}/staff/grading`);
  await reviewer.getByRole('link', { name: ESSAY }).click();
  await expect(
    reviewer.getByText('Water expands when it freezes, so ice is less dense and floats.')
  ).toBeVisible();
  await reviewer.getByLabel(/^Marks/).fill('2');
  await reviewer.getByLabel(/^Feedback/).fill('Say why lower density makes it float.');
  await reviewer.getByRole('button', { name: 'Save mark and go to the next' }).click();
  await expect(reviewer.getByText('Marked.').first()).toBeVisible();

  // The learner sees 4 of 5: 2 marked automatically, 2 by hand, with the marker's feedback and the answers.
  await learner.goto(attemptUrl);
  await expect(learner.getByText('Your score')).toBeVisible();
  await expect(learner.getByText('/ 5')).toBeVisible();
  await expect(learner.getByText('4', { exact: true }).first()).toBeVisible();
  await expect(learner.getByText('Say why lower density makes it float.')).toBeVisible();
  await expect(
    learner.getByText('Water expands as it freezes, so ice is less dense.')
  ).toBeVisible();

  // The guardian sees it in the learner's progress (80%).
  await guardian.goto(`${WEB}/family`);
  await guardian.getByRole('link', { name: `See ${LEARNER_NAME}'s progress` }).click();
  const results = guardian.getByRole('list', { name: 'Assessment results' });
  await expect(results).toContainText(TITLE);
  await expect(results).toContainText('80%');
});
