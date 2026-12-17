import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { Library, LibraryResourceView } from '@/features/learning/library';
import { SubjectOutlineView } from '@/features/learning/subject-outline';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => search,
  usePathname: () => '/learn/library',
}));

beforeEach(() => {
  tokenStore.set('token');
  replace.mockReset();
  search = new URLSearchParams();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:doc', revokeObjectURL: () => undefined })
  );
});
afterEach(() => vi.unstubAllGlobals());

const learner: Session = {
  user: { id: 'learner', displayName: 'Baraka Mwangi', email: 'baraka@example.com' },
  roles: ['learner'],
  permissions: ['learner.profile'],
  surfaces: ['learn', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: learner }}>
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

function card(
  id: string,
  title: string,
  access: Record<string, unknown>,
  extra: Record<string, unknown> = {}
) {
  return {
    id,
    reference: 'R000042',
    type: 'Notes',
    title,
    summary: 'Worked examples.',
    author: { id: 'a', name: 'Phronesis' },
    coAuthors: [],
    grades: [7],
    subjects: [{ code: 'mathematics', name: 'Mathematics' }],
    publishedAt: '2026-12-02T08:00:00Z',
    featured: false,
    access: {
      level: 'Premium',
      mode: 'Preview',
      reason: 'NotEntitled',
      previewPages: 2,
      previewSeconds: null,
      ...access,
    },
    ...extra,
  };
}

const facets = {
  types: [{ value: 'Notes', count: 2 }],
  grades: [{ value: '7', count: 2 }],
  subjects: [{ value: 'mathematics', count: 2 }],
  access: [
    { value: 'Premium', count: 1 },
    { value: 'Free', count: 1 },
  ],
};

describe('the library', () => {
  it('opens with featured and newest resources and puts a search in the address', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/library/search': () =>
        json(200, {
          items: [
            card('r1', 'Adding fractions', {}),
            card('r2', 'Fractions sample', {
              level: 'Free',
              mode: 'Full',
              reason: 'Free',
              previewPages: null,
            }),
          ],
          page: 1,
          size: 24,
          total: 2,
          facets,
        }),
      '/api/v1/library/lists/Featured': () =>
        json(200, [
          card(
            'r2',
            'Fractions sample',
            { level: 'Free', mode: 'Full', reason: 'Free', previewPages: null },
            { featured: true }
          ),
        ]),
      '/api/v1/library/lists/Popular': () => json(200, []),
    });
    const { container } = withSession(<Library />);

    const featured = await screen.findByRole('list', { name: 'Featured resources' });
    expect(featured).toHaveTextContent('Fractions sample');
    const newest = await screen.findByRole('list', { name: 'Newest resources' });
    expect(newest).toHaveTextContent('Premium · preview');
    expect(screen.getAllByRole('link', { name: 'Adding fractions' })[0]).toHaveAttribute(
      'href',
      '/learn/library/r1'
    );
    expect(screen.queryByRole('heading', { name: 'Popular this month' })).not.toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.type(screen.getByLabelText('Search the library'), 'fractoins');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(replace).toHaveBeenCalledWith('/learn/library?q=fractoins&sort=Relevance', {
      scroll: false,
    });
    expect(calls.some((c) => c.path === '/api/v1/library/search')).toBe(true);
  });

  it('shows the counts for each filter and narrows by them', async () => {
    search = new URLSearchParams('q=fractions');
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/library/search': () => json(200, { items: [], page: 1, size: 24, total: 0, facets }),
    });
    withSession(<Library />);

    expect(await screen.findByText('Nothing found')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Featured' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox', { name: 'Access' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Free (1)' }));
    expect(replace).toHaveBeenCalledWith('/learn/library?q=fractions&access=Free', {
      scroll: false,
    });
  });
});

function libraryResource(access: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    reference: 'R000042',
    type: 'PastPaper',
    title: 'Mathematics Paper 1, 2024',
    description: 'A national paper.',
    author: { id: 'a', name: 'Phronesis' },
    coAuthors: [],
    classification: {
      grades: [9],
      subjects: [{ code: 'mathematics', name: 'Mathematics' }],
      topics: [{ id: 't1', grade: 9, subjectCode: 'mathematics', number: '1.2', name: 'Indices' }],
      objectives: [],
      tags: [],
    },
    version: 1,
    publishedAt: '2026-12-02T08:00:00Z',
    exam: {
      kind: 'PastPaper',
      year: 2024,
      term: null,
      paperNumber: 1,
      durationMinutes: 150,
      totalMarks: 100,
      source: null,
    },
    hasMarkingScheme: false,
    access: {
      level: 'Premium',
      mode: 'Preview',
      reason: 'NotEntitled',
      previewPages: 2,
      previewSeconds: null,
      ...access,
    },
    ...extra,
  };
}

describe('a library resource', () => {
  it('shows the preview pages and says what the whole resource needs', async () => {
    fakeApi({
      '/api/v1/library/resources/r1': () => json(200, libraryResource({})),
      '/api/v1/library/resources/r1/file-link': () =>
        json(200, {
          url: '/api/v1/files/resources/tok',
          expiresAt: '2026-12-02T10:05:00Z',
          mode: 'Preview',
          pages: 2,
          format: 'Pdf',
        }),
      '/api/v1/files/resources/tok': () =>
        new Response(new Blob(['%PDF-1.7']), { headers: { 'content-type': 'application/pdf' } }),
    });
    withSession(<LibraryResourceView id="r1" />);

    expect(await screen.findByText("You're seeing a preview")).toBeInTheDocument();
    expect(screen.getByText(/The first 2 pages/)).toBeInTheDocument();
    expect(await screen.findByTitle('Mathematics Paper 1, 2024')).toHaveAttribute(
      'src',
      'blob:doc'
    );
    expect(
      screen.getByText(/National past paper · 2024 · Paper 1 · 150 minutes · 100 marks/)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1.2 Indices' })).toHaveAttribute(
      'href',
      '/learn/library?grade=9&subject=mathematics&topic=t1'
    );
  });

  it('keeps a locked resource closed and never asks for its file', async () => {
    const calls = fakeApi({
      '/api/v1/library/resources/r1': () =>
        json(200, libraryResource({ mode: 'Locked', previewPages: null })),
    });
    const { container } = withSession(<LibraryResourceView id="r1" />);

    expect(await screen.findByText('This is a premium resource')).toBeInTheDocument();
    await expectNoA11yViolations(container);
    expect(calls.some((c) => c.path.endsWith('/file-link'))).toBe(false);
  });
});

describe('the subject outline', () => {
  it('links each sub-strand to its resources once the library is released', async () => {
    fakeApi({
      '/api/v1/features': () => json(200, ['subjects', 'library']),
      '/api/v1/curriculum/grades/7/subjects/mathematics': () =>
        json(200, {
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
                  outcomes: [],
                },
              ],
            },
          ],
        }),
    });
    withSession(<SubjectOutlineView grade={7} code="mathematics" />);

    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Resources for 1.2 Fractions' })).toHaveAttribute(
        'href',
        '/learn/library?grade=7&subject=mathematics&topic=ss1'
      )
    );
  });
});
