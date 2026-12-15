import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { ContentReview, ContentReviewQueue } from '@/features/content/content-review';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/content-review',
}));

beforeEach(() => {
  tokenStore.set('token');
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:doc', revokeObjectURL: () => undefined })
  );
});
afterEach(() => vi.unstubAllGlobals());

const reviewer: Session = {
  user: { id: 'rev', displayName: 'Achieng Odera', email: 'achieng@phronesis.co.ke' },
  roles: ['academic_reviewer'],
  permissions: ['content.review', 'teachers.review'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode, session: Session = reviewer) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

function resource(
  status: string,
  overrides: Record<string, unknown> = {},
  versionOverrides: Record<string, unknown> = {}
) {
  return {
    id: 'r1',
    reference: 'R000042',
    type: 'Notes',
    title: 'Adding fractions',
    description: 'Worked examples.',
    status,
    author: { id: 'author', name: 'Amina Otieno' },
    licence: {
      type: 'ContributorLicence',
      rightsHolder: 'Amina Otieno',
      reference: 'Phronesis teacher agreement',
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
      topics: [
        { id: 'ss1', grade: 7, subjectCode: 'mathematics', number: '1.2', name: 'Fractions' },
      ],
      objectives: [],
      tags: ['revision'],
    },
    publishedVersion: null,
    versions: [
      {
        number: 1,
        status,
        changeNote: 'First version',
        createdAt: '2026-12-02T08:00:00Z',
        submittedAt: '2026-12-02T09:00:00Z',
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
        ...versionOverrides,
      },
    ],
    comments: [],
    coAuthors: [],
    createdAt: '2026-12-02T08:00:00Z',
    updatedAt: '2026-12-02T09:00:00Z',
    ...overrides,
  };
}

const fileRoutes = {
  '/api/v1/admin/content-review/r1/file-link': () =>
    json(200, {
      url: '/api/v1/files/resources/tok',
      expiresAt: '2026-12-02T10:05:00Z',
      mode: 'View',
      pages: null,
      format: 'Pdf',
    }),
  '/api/v1/files/resources/tok': () =>
    new Response(new Blob(['%PDF-1.7']), { headers: { 'content-type': 'application/pdf' } }),
};

const mine = { id: 'rev', name: 'Achieng Odera' };

describe('the content review queue', () => {
  it('lists resources waiting for a reviewer', async () => {
    fakeApi({
      '/api/v1/admin/content-review': () =>
        json(200, {
          data: [
            {
              id: 'r1',
              reference: 'R000042',
              type: 'Notes',
              title: 'Adding fractions',
              status: 'Submitted',
              author: { id: 'author', name: 'Amina Otieno' },
              version: 1,
              grades: [7],
              subjectCodes: ['mathematics'],
              submittedAt: '2026-12-02T09:00:00Z',
              reviewer: null,
            },
          ],
          meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
        }),
    });
    const { container } = withSession(<ContentReviewQueue />);

    expect(await screen.findByRole('link', { name: 'Adding fractions' })).toHaveAttribute(
      'href',
      '/staff/content-review/r1'
    );
    expect(screen.getByText('Not taken')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });
});

describe('reviewing a resource', () => {
  it('takes a waiting resource and shows its document with a watermark-safe in-memory copy', async () => {
    const calls = fakeApi({
      '/api/v1/admin/content-review/r1': () => json(200, resource('Submitted')),
      '/api/v1/admin/content-review/r1/start': () =>
        json(200, resource('InReview', {}, { reviewer: mine })),
      ...fileRoutes,
    });
    withSession(<ContentReview id="r1" />);

    expect(await screen.findByTitle('Adding fractions')).toHaveAttribute('src', 'blob:doc');
    expect(screen.getByText('Grade 7 1.2 Fractions')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Accurate/ })).toBeDisabled();
    // The page is scanned in a real browser (tests/e2e): axe can't look inside frames under jsdom.

    await userEvent.click(screen.getByRole('button', { name: 'Take this review' }));
    expect(await screen.findByText('Reviewer: you')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Accurate/ })).toBeEnabled();
    expect(calls.some((c) => c.path.endsWith('/start'))).toBe(true);
  });

  it('approves only with every check confirmed, and can publish in the same step', async () => {
    const allChecks = ['CurriculumFit', 'Accuracy', 'Language', 'Rights', 'Safeguarding'];
    const calls = fakeApi({
      '/api/v1/admin/content-review/r1': () =>
        json(200, resource('InReview', {}, { reviewer: mine, checks: allChecks.slice(0, 4) })),
      '/api/v1/admin/content-review/r1/checks': () =>
        json(200, resource('InReview', {}, { reviewer: mine, checks: allChecks })),
      '/api/v1/admin/content-review/r1/approve': () =>
        json(
          200,
          resource(
            'Published',
            { publishedVersion: 1 },
            { reviewer: mine, checks: allChecks, status: 'Published' }
          )
        ),
      ...fileRoutes,
    });
    withSession(<ContentReview id="r1" />);

    expect(await screen.findByRole('button', { name: 'Approve' })).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: /Safe for children/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled());
    expect(calls.find((c) => c.path.endsWith('/checks'))?.body).toEqual({ checks: allChecks });

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Publish it now' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Published')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/approve'))?.body).toEqual({
      note: null,
      publish: true,
      publishAt: null,
    });
  });

  it('asks what to change before sending a resource back', async () => {
    const calls = fakeApi({
      '/api/v1/admin/content-review/r1': () =>
        json(200, resource('InReview', {}, { reviewer: mine })),
      '/api/v1/admin/content-review/r1/request-changes': () =>
        json(200, resource('ChangesRequested', {}, { reviewer: mine })),
      ...fileRoutes,
    });
    withSession(<ContentReview id="r1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Request changes' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send back to the author' }));
    expect(within(dialog).getByText('Tell the author what to change.')).toBeInTheDocument();

    await userEvent.type(
      within(dialog).getByLabelText(/What should change/),
      'Add a worked example.'
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send back to the author' }));
    expect((await screen.findAllByText('Changes requested')).length).toBeGreaterThan(0);
    expect(calls.find((c) => c.path.endsWith('/request-changes'))?.body).toEqual({
      message: 'Add a worked example.',
    });
  });

  it("doesn't offer to review your own resource", async () => {
    fakeApi({
      '/api/v1/admin/content-review/r1': () =>
        json(200, resource('Submitted', { author: { id: 'rev', name: 'Achieng Odera' } })),
      ...fileRoutes,
    });
    withSession(<ContentReview id="r1" />);

    expect(await screen.findByText('This is your own resource')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take this review' })).not.toBeInTheDocument();
  });
});
