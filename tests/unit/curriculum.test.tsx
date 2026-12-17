import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { CurriculumImport } from '@/features/staff/curriculum/curriculum-import';
import { CurriculumOverview } from '@/features/staff/curriculum/curriculum-overview';
import { OutlineEditor } from '@/features/staff/curriculum/outline-editor';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/curriculum',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'cm', displayName: 'Wairimu Ndegwa', email: 'wairimu@phronesis.co.ke' },
  roles: ['content_manager'],
  permissions: ['curriculum.manage'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const overview = {
  name: 'Competency-Based Curriculum (CBC)',
  levels: [{ code: 'junior_school', name: 'Junior School', sortOrder: 1, isArchived: false }],
  grades: [
    {
      number: 7,
      name: 'Grade 7',
      levelCode: 'junior_school',
      sortOrder: 7,
      isArchived: false,
      offerings: [{ subjectCode: 'mathematics', isArchived: false, strands: 2 }],
    },
  ],
  subjects: [
    { code: 'mathematics', name: 'Mathematics', sortOrder: 1, isArchived: false },
    { code: 'english', name: 'English', sortOrder: 2, isArchived: false },
  ],
};

describe('the curriculum overview', () => {
  it("shows each grade's subjects and offers one at the switch", async () => {
    const calls = fakeApi({
      '/api/v1/admin/curriculum': () => json(200, overview),
      '/api/v1/admin/curriculum/grades/7/subjects/english': () => json(200, overview),
    });
    const { container } = withSession(<CurriculumOverview />);

    const list = await screen.findByRole('list', { name: 'Subjects in Grade 7' });
    expect(within(list).getByText('2 strands')).toBeInTheDocument();
    expect(
      within(list).getByRole('link', { name: 'Edit the Mathematics outline for Grade 7' })
    ).toHaveAttribute('href', '/staff/curriculum/7/mathematics');
    await expectNoA11yViolations(container);

    await userEvent.click(within(list).getByRole('switch', { name: 'Offer English in Grade 7' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/subjects/english'))?.body).toEqual({
        offered: true,
      })
    );
  });

  it("adds a subject and shows the API's reason when the code is taken", async () => {
    const calls = fakeApi({
      '/api/v1/admin/curriculum': () => json(200, overview),
      '/api/v1/admin/curriculum/subjects': () =>
        problem(409, 'curriculum.taken', 'That code is already used here. Choose another.'),
    });
    withSession(<CurriculumOverview />);

    await userEvent.click(await screen.findByRole('button', { name: 'Add a subject' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'Mathematics');
    await userEvent.type(within(dialog).getByLabelText(/^Code/), 'mathematics');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add subject' }));

    expect(await within(dialog).findByText(/already used here/)).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/subjects'))?.body).toEqual({
      code: 'mathematics',
      name: 'Mathematics',
    });
  });
});

const outline = {
  offeringId: 'off7',
  grade: 7,
  gradeName: 'Grade 7',
  subjectCode: 'mathematics',
  subjectName: 'Mathematics',
  isOffered: true,
  strands: [
    {
      id: 's1',
      number: '1.0',
      name: 'Numbers',
      isArchived: false,
      subStrands: [
        {
          id: 'ss1',
          number: '1.1',
          name: 'Whole numbers',
          lessons: 8,
          isArchived: false,
          prerequisites: [],
          outcomes: [
            { id: 'o1', text: 'read and write numbers up to 1,000,000', isArchived: false },
          ],
        },
      ],
    },
    { id: 's2', number: '2.0', name: 'Measurement', isArchived: false, subStrands: [] },
  ],
};

describe('the outline editor', () => {
  it('shows the outline, reorders strands and adds a sub-strand', async () => {
    const calls = fakeApi({
      '/api/v1/admin/curriculum/grades/7/subjects/mathematics': () => json(200, outline),
      '/api/v1/admin/curriculum/order': () => json(200, outline),
      '/api/v1/admin/curriculum/strands/s2/sub-strands': () => json(200, outline),
    });
    const { container } = withSession(<OutlineEditor grade={7} code="mathematics" />);

    expect(await screen.findByText(/read and write numbers up to 1,000,000/)).toBeInTheDocument();
    expect(screen.getByText('8 lessons')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move strand 1.0 up' })).toBeDisabled();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Move strand 1.0 down' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/order'))?.body).toEqual({
        kind: 'Strand',
        parentId: 'off7',
        ids: ['s2', 's1'],
      })
    );

    const addButtons = screen.getAllByRole('button', { name: 'Add a sub-strand' });
    await userEvent.click(addButtons[1]!);
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Number/), '2.1');
    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'Length');
    await userEvent.type(within(dialog).getByLabelText(/Suggested lessons/), '6');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add sub-strand' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/sub-strands'))?.body).toEqual({
        number: '2.1',
        name: 'Length',
        lessons: 6,
      })
    );
  });

  it('chooses prerequisites from the same subject in any grade', async () => {
    const grade8 = {
      ...outline,
      offeringId: 'off8',
      grade: 8,
      gradeName: 'Grade 8',
      strands: [
        {
          id: 's8',
          number: '1.0',
          name: 'Numbers',
          isArchived: false,
          subStrands: [
            { ...outline.strands[0]!.subStrands[0]!, id: 'ss8', name: 'Integers', outcomes: [] },
          ],
        },
      ],
    };
    const calls = fakeApi({
      '/api/v1/admin/curriculum': () =>
        json(200, {
          ...overview,
          grades: [overview.grades[0], { ...overview.grades[0], number: 8, name: 'Grade 8' }],
        }),
      '/api/v1/admin/curriculum/grades/7/subjects/mathematics': () => json(200, outline),
      '/api/v1/admin/curriculum/grades/8/subjects/mathematics': () => json(200, grade8),
      '/api/v1/admin/curriculum/sub-strands/ss1': () => json(200, outline),
    });
    withSession(<OutlineEditor grade={7} code="mathematics" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Prerequisites of 1.1' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: '1.1 Integers' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save prerequisites' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/sub-strands/ss1'))?.body).toMatchObject({
        prerequisites: ['ss8'],
        setLessons: false,
      })
    );
  });
});

describe('importing the curriculum', () => {
  const preview = (overrides: Record<string, unknown> = {}) => ({
    fileName: 'cbc.xlsx',
    rows: 3,
    problems: [],
    changes: [
      { action: 'Added', what: 'Grade 7 Mathematics · strand 1.0 Numbers', detail: null },
      {
        action: 'Archived',
        what: 'Grade 7 Mathematics · strand 9.0 Old',
        detail: 'not in the file',
      },
    ],
    added: 1,
    changed: 0,
    archived: 1,
    fingerprint: 'abc',
    ...overrides,
  });

  async function chooseFile(container: HTMLElement) {
    const file = new File(['PK'], 'cbc.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await userEvent.upload(container.querySelector('input[type="file"]')!, file);
    await userEvent.click(screen.getByRole('button', { name: 'Check the file' }));
  }

  it('lists problems with their rows and offers nothing to apply', async () => {
    fakeApi({
      '/api/v1/admin/curriculum/versions': () => json(200, []),
      '/api/v1/admin/curriculum/import/preview': () =>
        json(
          200,
          preview({
            problems: [
              {
                row: 4,
                column: 'Lessons',
                message: 'Give a whole number of lessons from 0 to 200.',
              },
            ],
            changes: [],
          })
        ),
    });
    const { container } = withSession(<CurriculumImport />);
    expect(await screen.findByText('No imports yet')).toBeInTheDocument();

    await chooseFile(container);

    const problems = await screen.findByRole('list', { name: 'Problems' });
    expect(problems).toHaveTextContent('Row 4 · Lessons: Give a whole number of lessons');
    expect(screen.queryByRole('button', { name: 'Apply these changes' })).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('shows every change, then applies it with who approved it', async () => {
    const calls = fakeApi({
      '/api/v1/admin/curriculum/versions': () =>
        json(200, [
          {
            number: 1,
            approvedBy: 'Dr. Achieng Odera',
            approvedOn: '2026-11-30',
            notes: null,
            fileName: 'cbc.xlsx',
            importedBy: 'Wairimu Ndegwa',
            importedAt: '2026-12-01T07:00:00Z',
            added: 1,
            changed: 0,
            archived: 1,
          },
        ]),
      '/api/v1/admin/curriculum/import/preview': () => json(200, preview()),
      '/api/v1/admin/curriculum/import/apply': () =>
        json(200, {
          number: 2,
          approvedBy: 'x',
          approvedOn: '2026-11-30',
          notes: null,
          fileName: 'cbc.xlsx',
          importedBy: 'You',
          importedAt: '2026-12-01T08:00:00Z',
          added: 1,
          changed: 0,
          archived: 1,
        }),
    });
    const { container } = withSession(<CurriculumImport />);
    expect(await screen.findByText(/Approved by Dr. Achieng Odera/)).toBeInTheDocument();

    await chooseFile(container);
    expect(await screen.findByRole('list', { name: 'Archived' })).toHaveTextContent(
      'strand 9.0 Old'
    );

    await userEvent.click(screen.getByRole('button', { name: 'Apply these changes' }));
    expect(
      screen.getByText('Name the person at Phronesis who approved this content.')
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Approved by/), 'Dr. Achieng Odera');
    await userEvent.click(screen.getByRole('button', { name: 'Apply these changes' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/import/apply'))?.body).toEqual({ multipart: true })
    );
    expect(await screen.findByText('Applied as version 2.')).toBeInTheDocument();
  });
});
