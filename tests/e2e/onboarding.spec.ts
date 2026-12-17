import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** A new learner gives their details before anything else. The API is answered by route handlers. */
const API = 'http://localhost:5145/api/v1';

const reference = {
  counties: [
    { code: 22, name: 'Kiambu' },
    { code: 47, name: 'Nairobi City' },
  ],
  levels: [
    { code: 'junior_school', name: 'Junior School' },
    { code: 'senior_school', name: 'Senior School' },
  ],
  grades: [
    {
      number: 8,
      name: 'Grade 8',
      level: 'junior_school',
      subjects: [
        { code: 'english', name: 'English' },
        { code: 'mathematics', name: 'Mathematics' },
      ],
    },
  ],
};

async function fakeApi(page: Page) {
  let profile: Record<string, unknown> | null = null;
  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const cors = {
      'access-control-allow-origin': new URL(page.url() || 'http://localhost:3317').origin,
      'access-control-allow-credentials': 'true',
    };
    const ok = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
        headers: cors,
      });

    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          ...cors,
          'access-control-allow-headers': 'authorization,content-type,x-correlation-id',
          'access-control-allow-methods': 'GET,POST,PUT',
        },
      });
    }
    if (path === '/auth/refresh')
      return ok({ accessToken: 'a', expiresAt: new Date(Date.now() + 600_000).toISOString() });
    if (path === '/features') return ok([]);
    if (path === '/reference') return ok(reference);
    if (path === '/auth/me') {
      return ok({
        user: {
          id: '01900000-0000-7000-8000-000000000011',
          displayName: 'Wanjiku Njoroge',
          email: 'wanjiku@example.co.ke',
        },
        roles: ['learner'],
        permissions: ['learner.profile'],
        surfaces: ['learn', 'account'],
        pendingAgreements: [],
        profilesToComplete: profile ? [] : ['learner'],
        mfa: { enabled: false, staffAccessNeedsSetUp: false },
      });
    }
    if (path === '/me/learner-profile' && request.method() === 'PUT') {
      profile = {
        id: '01900000-0000-7000-8000-0000000000f1',
        admissionNumber: 'PH26-000042',
        status: 'Active',
        isMinor: true,
        ...(request.postDataJSON() as object),
      };
      return ok(profile);
    }
    if (path === '/me/learner-profile' && profile) return ok(profile);
    return route.fulfill({ status: 404, headers: cors });
  });
}

const scan = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations.map((v) => `${v.id}: ${v.help}`);

test('a new learner gives their details first, then sees their admission number', async ({
  page,
}) => {
  await fakeApi(page);
  await page.goto('/account');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tell us about your studies' })
  ).toBeVisible();
  expect(await scan(page)).toEqual([]);

  await page.getByLabel(/Date of birth/).fill('2012-03-14');
  await page.getByRole('combobox', { name: /Grade/ }).click();
  await page.getByRole('option', { name: 'Grade 8' }).click();
  await page.getByRole('checkbox', { name: 'English' }).click();
  await page.getByRole('checkbox', { name: 'Mathematics' }).click();
  await page.getByRole('combobox', { name: /County/ }).click();
  await page.getByRole('option', { name: 'Kiambu' }).click();
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expect(page.getByText('PH26-000042')).toBeVisible();
  await expect(page.getByText('English, Mathematics')).toBeVisible();
  expect(await scan(page)).toEqual([]);
});
