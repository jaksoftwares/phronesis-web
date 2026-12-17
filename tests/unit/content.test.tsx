import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { ResourceStudio } from '@/features/content/resource-studio';
import { ResourcesList } from '@/features/content/resources-list';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/content',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const staff: Session = {
  user: { id: 'cm', displayName: 'Wairimu Ndegwa', email: 'wairimu@phronesis.co.ke' },
  roles: ['content_manager'],
  permissions: ['content.manage', 'curriculum.manage'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode, session: Session = staff) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const reference = {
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
};

const outline = {
  offeringId: 'off7',
  grade: 7,
  gradeName: 'Grade 7',
  subjectCode: 'mathematics',
  subjectName: 'Mathematics',
  isOffered: true,
  source: null,
  strands: [
    {
      id: 's1',
      number: '1.0',
      name: 'Numbers',
      isArchived: false,
      subStrands: [
        {
          id: 'ss1',
          number: '1.2',
          name: 'Fractions',
          lessons: 8,
          isArchived: false,
          prerequisites: [],
          outcomes: [
            { id: 'o1', text: 'add fractions with different denominators', isArchived: false },
          ],
        },
      ],
    },
  ],
};

function version(overrides: Record<string, unknown> = {}) {
  return {
    number: 1,
    status: 'Draft',
    changeNote: null,
    createdAt: '2026-12-02T08:00:00Z',
    submittedAt: null,
    reviewer: null,
    reviewStartedAt: null,
    checks: [],
    decidedAt: null,
    scheduledFor: null,
    publishedAt: null,
    file: {
      name: 'fractions.pdf',
      sizeBytes: 204800,
      pages: 6,
      uploadedAt: '2026-12-02T08:05:00Z',
    },
    video: null,
    previewVideo: null,
    ...overrides,
  };
}

function resource(overrides: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    reference: 'R000042',
    type: 'Notes',
    title: 'Adding fractions',
    description: 'Worked examples.',
    status: 'Draft',
    author: { id: 'cm', name: 'Wairimu Ndegwa' },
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
    classification: { grades: [], subjects: [], topics: [], objectives: [], tags: [] },
    publishedVersion: null,
    versions: [version()],
    comments: [],
    coAuthors: [],
    createdAt: '2026-12-02T08:00:00Z',
    updatedAt: '2026-12-02T08:05:00Z',
    ...overrides,
  };
}

describe('the resources list', () => {
  it('lists resources and starts a new draft in the studio', async () => {
    const calls = fakeApi({
      '/api/v1/admin/resources': ({ method }) =>
        method === 'POST'
          ? json(201, resource())
          : json(200, {
              data: [
                {
                  id: 'r1',
                  reference: 'R000042',
                  type: 'Notes',
                  title: 'Adding fractions',
                  status: 'InReview',
                  author: { id: 'cm', name: 'Wairimu Ndegwa' },
                  grades: [7],
                  subjectCodes: ['mathematics'],
                  updatedAt: '2026-12-02T08:05:00Z',
                },
              ],
              meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
            }),
    });
    const { container } = withSession(<ResourcesList mode="staff" />);

    expect(await screen.findByRole('link', { name: 'Adding fractions' })).toHaveAttribute(
      'href',
      '/staff/content/r1'
    );
    expect(screen.getByText('In review')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'New resource' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Title/), 'Adding fractions');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start draft' }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/staff/content/r1'));
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      type: 'Notes',
      title: 'Adding fractions',
      description: null,
    });
  });

  it("doesn't offer teachers marking schemes", async () => {
    fakeApi({
      '/api/v1/me/resources': () =>
        json(200, {
          data: [],
          meta: { pagination: { page: 1, size: 20, totalItems: 0, totalPages: 0 } },
        }),
    });
    withSession(<ResourcesList mode="teacher" />);

    expect(await screen.findByText('No resources yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'New resource' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('combobox', { name: /Kind of resource/ })
    );
    expect(screen.queryByRole('option', { name: 'Marking scheme' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Past paper' })).toBeInTheDocument();
  });
});

describe('the content studio', () => {
  it('places a draft in the curriculum and sends it for review', async () => {
    const calls = fakeApi({
      '/api/v1/admin/resources/r1': () => json(200, resource()),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/curriculum/grades/7/subjects/mathematics': () => json(200, outline),
      '/api/v1/admin/resources/r1/classification': () =>
        json(
          200,
          resource({
            classification: {
              grades: [7],
              subjects: [{ code: 'mathematics', name: 'Mathematics' }],
              topics: [],
              objectives: [],
              tags: ['revision'],
            },
          })
        ),
      '/api/v1/admin/resources/r1/submit': () =>
        json(
          200,
          resource({
            status: 'Submitted',
            versions: [version({ status: 'Submitted', submittedAt: '2026-12-02T09:00:00Z' })],
          })
        ),
    });
    const { container } = withSession(<ResourceStudio mode="staff" id="r1" />);

    expect(await screen.findByRole('heading', { name: 'Adding fractions' })).toBeInTheDocument();
    expect(screen.getByText(/fractions\.pdf/)).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Grade 7' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mathematics' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: '1.2 Fractions' }));
    await userEvent.click(
      await screen.findByRole('checkbox', { name: 'add fractions with different denominators' })
    );
    await userEvent.type(screen.getByLabelText(/^Tags/), 'revision, KCSE');
    await userEvent.click(screen.getByRole('button', { name: 'Save curriculum' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/classification'))?.body).toEqual({
        grades: [7],
        subjects: ['mathematics'],
        topics: ['ss1'],
        objectives: ['o1'],
        tags: ['revision', 'KCSE'],
      })
    );
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/What's in this version/), 'First version');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for review' }));
    expect((await screen.findAllByText('Waiting for review')).length).toBeGreaterThan(0);
    expect(calls.find((c) => c.path.endsWith('/submit'))?.body).toEqual({
      changeNote: 'First version',
    });
  });

  it("shows the API's reason when sending for review fails", async () => {
    fakeApi({
      '/api/v1/admin/resources/r1': () => json(200, resource()),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/resources/r1/submit': () =>
        problem(400, 'common.validation_failed', 'Some details need fixing.', {
          classification: ['Choose at least one grade and subject before sending it for review.'],
        }),
    });
    withSession(<ResourceStudio mode="staff" id="r1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Send for review' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Send for review' })
    );
    expect(
      await screen.findByText(/at least one grade and subject|Some details need fixing/)
    ).toBeInTheDocument();
  });

  it('keeps a live resource fixed until a new version is started, and lets staff publish approved ones', async () => {
    const calls = fakeApi({
      '/api/v1/admin/resources/r1': () =>
        json(
          200,
          resource({
            status: 'Published',
            publishedVersion: 1,
            versions: [version({ status: 'Published', publishedAt: '2026-12-02T10:00:00Z' })],
          })
        ),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/resources/r1/versions': () =>
        json(
          200,
          resource({
            publishedVersion: 1,
            versions: [version({ status: 'Published' }), version({ number: 2 })],
          })
        ),
    });
    withSession(<ResourceStudio mode="staff" id="r1" />);

    expect(
      await screen.findByText(/It is live\. To change it, start a new version/)
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Start a new version' }));
    expect(await screen.findByText(/version 2 \(version 1 is live\)/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toBeEnabled();
    expect(calls.some((c) => c.path.endsWith('/versions') && c.method === 'POST')).toBe(true);
  });

  it('records exam details for a past paper and shows the publishing settings only to staff', async () => {
    const calls = fakeApi({
      '/api/v1/me/resources/r1': () =>
        json(
          200,
          resource({
            type: 'PastPaper',
            licence: {
              type: 'ContributorLicence',
              rightsHolder: 'Amina Otieno',
              reference: null,
              expiresOn: null,
            },
          })
        ),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/resources/r1/exam': () => json(200, resource({ type: 'PastPaper' })),
    });
    withSession(<ResourceStudio mode="teacher" id="r1" />, {
      ...staff,
      roles: ['teacher'],
      permissions: ['content.contribute'],
      surfaces: ['teach'],
    });

    expect(await screen.findByRole('heading', { name: 'Exam details' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Publishing' })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Year/), '2024');
    await userEvent.type(screen.getByLabelText(/^Duration/), '150');
    await userEvent.type(screen.getByLabelText(/^Total marks/), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Save exam details' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/exam'))?.body).toEqual({
        kind: 'PastPaper',
        year: 2024,
        term: null,
        paperNumber: null,
        durationMinutes: 150,
        totalMarks: 100,
        source: null,
      })
    );
  });

  it('previews the document through a short-lived link, as reviewers see it', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: () => 'blob:preview',
        revokeObjectURL: () => undefined,
      })
    );
    const calls = fakeApi({
      '/api/v1/admin/resources/r1': () => json(200, resource()),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/resources/r1/file-link': () =>
        json(200, {
          url: '/api/v1/files/resources/signed.token',
          expiresAt: '2026-12-02T10:05:00Z',
          mode: 'View',
          pages: null,
          format: 'Pdf',
        }),
      '/api/v1/files/resources/signed.token': () =>
        new Response(new Blob(['%PDF-1.7']), { headers: { 'content-type': 'application/pdf' } }),
    });
    withSession(<ResourceStudio mode="staff" id="r1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Preview' }));
    expect(await screen.findByTitle('Adding fractions')).toHaveAttribute('src', 'blob:preview');
    expect(calls.some((c) => c.path === '/api/v1/files/resources/signed.token')).toBe(true);
  });
});
