import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** The Staff Console pages in the production build, with the API answered by route handlers. */
const API = 'http://localhost:5145/api/v1';

const me = {
  user: {
    id: '01900000-0000-7000-8000-000000000009',
    displayName: 'Njeri Mwangi',
    email: 'njeri@phronesis.test',
  },
  roles: ['admin'],
  permissions: [
    'content.manage',
    'content.review',
    'legal.publish',
    'roles.assign',
    'roles.view',
    'security.view_events',
    'staff.manage',
    'users.suspend',
    'users.view',
  ],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

const person = {
  id: '01900000-0000-7000-8000-0000000000b1',
  displayName: 'Otieno Ouma',
  email: 'otieno@phronesis.test',
  status: 'Active',
  roles: ['support_agent'],
  isStaff: true,
  lastSignInAt: '2026-11-20T08:00:00Z',
};

const resource = {
  id: '01900000-0000-7000-8000-0000000000f1',
  reference: 'R000042',
  type: 'Notes',
  title: 'Adding fractions',
  description: 'Worked examples with diagrams.',
  status: 'ChangesRequested',
  author: { id: me.user.id, name: 'Njeri Mwangi' },
  licence: {
    type: 'PhronesisOriginal',
    rightsHolder: 'Phronesis',
    reference: null,
    expiresOn: null,
  },
  access: { level: 'Premium', previewPages: 2 },
  featuredAt: null,
  exam: null,
  markingScheme: null,
  rightsEvidence: null,
  classification: {
    grades: [7],
    subjects: [{ code: 'mathematics', name: 'Mathematics' }],
    topics: [],
    objectives: [],
    tags: ['revision'],
  },
  publishedVersion: null,
  versions: [
    {
      number: 1,
      status: 'ChangesRequested',
      changeNote: 'First version',
      createdAt: '2026-12-01T08:00:00Z',
      submittedAt: '2026-12-01T09:00:00Z',
      reviewer: { id: '01900000-0000-7000-8000-0000000000a9', name: 'Achieng Odera' },
      reviewStartedAt: '2026-12-01T10:00:00Z',
      checks: ['Accuracy'],
      decidedAt: null,
      scheduledFor: null,
      publishedAt: null,
      file: {
        name: 'fractions.pdf',
        sizeBytes: 204800,
        pages: 6,
        uploadedAt: '2026-12-01T08:05:00Z',
      },
      video: null,
      previewVideo: null,
    },
  ],
  comments: [
    {
      id: '01900000-0000-7000-8000-0000000000f2',
      version: 1,
      author: { id: '01900000-0000-7000-8000-0000000000a9', name: 'Achieng Odera' },
      kind: 'ChangesRequested',
      body: 'Add a worked example for 3/4 + 1/8.',
      replyToId: null,
      createdAt: '2026-12-01T11:00:00Z',
    },
  ],
  createdAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-01T11:00:00Z',
};

/** The same resource as a reviewer sees it while reviewing it (no file, so nothing is framed). */
const inReview = {
  ...resource,
  author: { id: '01900000-0000-7000-8000-0000000000a8', name: 'Amina Otieno' },
  status: 'InReview',
  comments: [],
  versions: [
    {
      ...resource.versions[0],
      status: 'InReview',
      file: null,
      reviewer: { id: me.user.id, name: 'Njeri Mwangi' },
    },
  ],
};

const fixtures: Record<string, unknown> = {
  '/auth/me': me,
  '/admin/content-review': {
    data: [
      {
        id: resource.id,
        reference: resource.reference,
        type: 'Notes',
        title: resource.title,
        status: 'InReview',
        author: inReview.author,
        version: 1,
        grades: [7],
        subjectCodes: ['mathematics'],
        submittedAt: '2026-12-01T09:00:00Z',
        reviewer: { id: me.user.id, name: 'Njeri Mwangi' },
      },
    ],
    meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
  },
  [`/admin/content-review/${resource.id}`]: inReview,
  '/reference': {
    counties: [],
    levels: [{ code: 'junior_school', name: 'Junior School' }],
    grades: [
      {
        number: 7,
        name: 'Grade 7',
        level: 'junior_school',
        subjects: [{ code: 'mathematics', name: 'Mathematics' }],
      },
    ],
  },
  '/curriculum/grades/7/subjects/mathematics': {
    offeringId: '01900000-0000-7000-8000-0000000000f3',
    grade: 7,
    gradeName: 'Grade 7',
    subjectCode: 'mathematics',
    subjectName: 'Mathematics',
    isOffered: true,
    source: null,
    strands: [],
  },
  '/admin/resources': {
    data: [
      {
        id: resource.id,
        reference: resource.reference,
        type: 'Notes',
        title: resource.title,
        status: 'ChangesRequested',
        author: resource.author,
        grades: [7],
        subjectCodes: ['mathematics'],
        updatedAt: resource.updatedAt,
      },
    ],
    meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
  },
  [`/admin/resources/${resource.id}`]: resource,
  '/features': [],
  '/admin/users': {
    data: [person],
    meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
  },
  [`/admin/users/${person.id}`]: {
    ...person,
    statusReason: null,
    statusChangedAt: null,
    emailVerifiedAt: '2026-11-20T08:00:00Z',
    staff: {
      departmentId: null,
      departmentName: 'Finance',
      jobTitle: 'Payments officer',
      joinedAt: '2026-11-20T08:00:00Z',
    },
    twoStepEnabled: true,
    activeSessions: 1,
    actions: {
      canSuspend: true,
      canReactivate: false,
      canResetTwoStep: false,
      rolesCanGrant: ['finance_admin'],
      rolesCanRemove: ['support_agent'],
    },
  },
  '/admin/staff': [
    {
      userId: person.id,
      displayName: person.displayName,
      email: person.email,
      status: 'Active',
      departmentId: null,
      departmentName: 'Finance',
      jobTitle: 'Payments officer',
      roles: ['support_agent'],
      twoStepEnabled: false,
      lastSignInAt: null,
    },
  ],
  '/admin/staff/invitations': [
    {
      id: '01900000-0000-7000-8000-0000000000c1',
      email: 'wanjiru@phronesis.test',
      displayName: 'Wanjiru Kamau',
      departmentId: null,
      departmentName: null,
      jobTitle: null,
      roles: ['content_manager'],
      status: 'Pending',
      invitedAt: '2026-11-20T08:00:00Z',
      expiresAt: '2026-11-27T08:00:00Z',
      invitedBy: 'Njeri Mwangi',
    },
  ],
  '/admin/departments': [
    { id: '01900000-0000-7000-8000-0000000000d1', name: 'Finance', staffCount: 1 },
  ],
  '/admin/roles': [
    {
      key: 'admin',
      name: 'Admin',
      description: 'Day-to-day operations.',
      kind: 'Staff',
      requiresMfa: true,
      maxHolders: null,
      holders: 1,
      permissions: ['users.view'],
    },
  ],
  '/admin/permissions': [
    {
      code: 'users.view',
      module: 'users',
      description: 'Find people.',
      roles: ['super_admin', 'admin'],
    },
  ],
  '/admin/security-events/types': ['auth.sign_in_succeeded', 'access.role_granted'],
  '/admin/security-events': {
    data: [
      {
        id: '01900000-0000-7000-8000-0000000000e1',
        type: 'access.role_granted',
        occurredAt: '2026-11-30T08:00:00Z',
        userId: '01900000-0000-7000-8000-0000000000b1',
        userName: 'Otieno Ouma',
        userEmail: 'otieno@phronesis.test',
        ipAddress: '41.90.1.2',
        device: 'Chrome on Windows',
        detail: 'finance_admin',
      },
    ],
    meta: { pagination: { page: 1, size: 25, totalItems: 1, totalPages: 1 } },
  },
  '/admin/legal-documents': [
    {
      kind: 'Terms',
      version: 1,
      title: 'Terms of use',
      changeSummary: null,
      publishedAt: '2026-11-20T08:00:00Z',
    },
  ],
  '/legal/terms': {
    kind: 'Terms',
    version: 1,
    title: 'Terms of use',
    body: '## 1. Using Phronesis\n\nBe kind.',
    changeSummary: null,
    publishedAt: '2026-11-20T08:00:00Z',
  },
  '/auth/invitation': {
    email: 'wanjiru@phronesis.test',
    displayName: 'Wanjiru Kamau',
    roles: ['Content Manager'],
    expiresAt: '2026-11-27T08:00:00Z',
  },
};

async function fakeApi(page: Page, signedIn = true) {
  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const cors = {
      'access-control-allow-origin': new URL(page.url() || 'http://localhost:3317').origin,
      'access-control-allow-credentials': 'true',
    };
    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          ...cors,
          'access-control-allow-headers': 'authorization,content-type,x-correlation-id',
          'access-control-allow-methods': 'GET,POST,PATCH,DELETE',
        },
      });
    }
    if (path === '/auth/refresh') {
      return route.fulfill(
        signedIn
          ? {
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                accessToken: 'a',
                expiresAt: new Date(Date.now() + 600_000).toISOString(),
              }),
              headers: cors,
            }
          : {
              status: 401,
              contentType: 'application/problem+json',
              body: '{"status":401,"code":"auth.session_ended"}',
              headers: cors,
            }
      );
    }
    if (path in fixtures) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(fixtures[path]),
        headers: cors,
      });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
}

const scan = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations.map((v) => `${v.id}: ${v.help}`);

test('the Staff Console opens on the first page the person may use, and its pages meet WCAG 2.2 AA', async ({
  page,
}) => {
  // Six pages, each with a full accessibility scan: well over the default limit on a phone-sized run.
  test.setTimeout(90_000);
  await fakeApi(page);
  await page.goto('/staff');
  await expect(page).toHaveURL(/\/staff\/users$/);
  await expect(page.getByRole('link', { name: 'Otieno Ouma' })).toBeVisible();
  expect(await scan(page)).toEqual([]);

  await page.getByRole('link', { name: 'Otieno Ouma' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Otieno Ouma' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Suspend account' })).toBeVisible();
  expect(await scan(page)).toEqual([]);

  for (const [path, heading] of [
    ['/staff/team', 'Staff and invitations'],
    ['/staff/departments', 'Departments'],
    ['/staff/roles', 'Roles and permissions'],
    ['/staff/security', 'Security events'],
    ['/staff/legal', 'Legal documents'],
    ['/staff/content', 'Content'],
    ['/staff/content-review', 'Content review'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole('table').first()).toBeVisible();
    expect(await scan(page), path).toEqual([]);
  }
});

test('the invitation page meets WCAG 2.2 AA', async ({ page }) => {
  await fakeApi(page, false);
  await page.goto('/accept-invitation?token=abc');
  await expect(page.getByText(/You're joining Phronesis Homeschool as/)).toBeVisible();
  expect(await scan(page)).toEqual([]);
});

test('the content studio shows a resource sent back for changes and meets WCAG 2.2 AA', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await fakeApi(page);
  await page.goto(`/staff/content/${resource.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Adding fractions' })).toBeVisible();
  await expect(page.getByText('Add a worked example for 3/4 + 1/8.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send for review' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Publishing' })).toBeVisible();
  expect(await scan(page)).toEqual([]);
});

test('reviewing a resource shows the checklist and decisions, and meets WCAG 2.2 AA', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await fakeApi(page);
  await page.goto(`/staff/content-review/${resource.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Adding fractions' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Safe for children/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Request changes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  expect(await scan(page)).toEqual([]);
});
