import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { QuestionBank } from '@/features/assessments/question-bank';
import { QuestionEditor } from '@/features/assessments/question-editor';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/questions',
}));

beforeEach(() => {
  tokenStore.set('token');
  replace.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const staff: Session = {
  user: { id: 'cm', displayName: 'Wairimu Ndegwa', email: 'wairimu@phronesis.co.ke' },
  roles: ['content_manager'],
  permissions: ['content.manage'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: staff }}>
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
      subjects: [{ code: 'integrated_science', name: 'Integrated Science' }],
    },
  ],
};

const outline = {
  offeringId: 'off7',
  grade: 7,
  gradeName: 'Grade 7',
  subjectCode: 'integrated_science',
  subjectName: 'Integrated Science',
  isOffered: true,
  source: null,
  strands: [
    {
      id: 's1',
      number: '1.0',
      name: 'Mixtures, Elements and Compounds',
      isArchived: false,
      subStrands: [
        {
          id: 'ss1',
          number: '1.1',
          name: 'Elements and Compounds',
          lessons: 8,
          isArchived: false,
          prerequisites: [],
          outcomes: [],
        },
      ],
    },
  ],
};

const empty = { grades: [], subjects: [], topics: [], objectives: [], tags: [] };
const noKey = { options: [], trueAnswer: null, acceptedAnswers: [], pairs: [], order: [] };

function question(overrides: Record<string, unknown> = {}, current: Record<string, unknown> = {}) {
  return {
    id: 'q1',
    reference: 'Q000042',
    status: 'Active',
    author: { id: 'cm', name: 'Wairimu Ndegwa' },
    current: {
      version: 1,
      type: 'MultipleChoice',
      stem: 'Which of these is a compound?',
      marks: 2,
      difficulty: 'Easy',
      explanation: 'Water is hydrogen and oxygen joined chemically.',
      gradingGuide: null,
      key: {
        ...noKey,
        options: [
          { id: 'o1', text: 'Oxygen', correct: false },
          { id: 'o2', text: 'Water', correct: true },
        ],
      },
      isLocked: false,
      ...current,
    },
    classification: empty,
    versions: [{ number: 1, isLocked: false, createdAt: '2026-12-01T08:00:00Z' }],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    ...overrides,
  };
}

const page = (data: unknown[]) => ({
  data,
  meta: { pagination: { page: 1, size: 20, totalItems: data.length, totalPages: 1 } },
});

describe('the question bank', () => {
  it('lists questions with their kind, marks, difficulty and place in the curriculum', async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/questions': () =>
        json(
          200,
          page([
            {
              id: 'q1',
              reference: 'Q000042',
              type: 'Matching',
              stem: 'Match each mixture to the best way of separating it.',
              marks: 3,
              difficulty: 'Medium',
              status: 'Active',
              author: { id: 'cm', name: 'Wairimu Ndegwa' },
              grades: [7],
              subjectCodes: ['integrated_science'],
              updatedAt: '2026-12-01T08:00:00Z',
            },
          ])
        ),
    });
    const { container } = withSession(<QuestionBank mode="staff" />);

    expect(await screen.findByRole('link', { name: /Match each mixture/ })).toHaveAttribute(
      'href',
      '/staff/questions/q1'
    );
    expect(screen.getByText('Q000042 · Matching')).toBeInTheDocument();
    expect(await screen.findByText('Grade 7 · Integrated Science')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New question' })).toHaveAttribute(
      'href',
      '/staff/questions/new'
    );
    await expectNoA11yViolations(container);
  });

  it('lets teachers narrow their own questions to a grade, subject and sub-strand', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/curriculum/grades/7/subjects/integrated_science': () => json(200, outline),
      '/api/v1/me/questions': () => json(200, page([])),
    });
    withSession(<QuestionBank mode="teacher" />);

    expect(await screen.findByText('No questions yet')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Sub-strand/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('combobox', { name: /^Grade/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Grade 7' }));
    await userEvent.click(screen.getByRole('combobox', { name: /^Subject/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Integrated Science' }));
    await userEvent.click(screen.getByRole('combobox', { name: /Sub-strand/ }));
    await userEvent.click(
      await screen.findByRole('option', { name: '1.1 Elements and Compounds' })
    );

    await waitFor(() => {
      const last = calls.filter((c) => c.path === '/api/v1/me/questions').at(-1)!;
      expect([last.query.get('grade'), last.query.get('subject'), last.query.get('topic')]).toEqual(
        ['7', 'integrated_science', 'ss1']
      );
    });
    expect(calls.some((c) => c.path === '/api/v1/admin/questions')).toBe(false);
    expect(screen.getByText('Nothing matches')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New question' })).toHaveAttribute(
      'href',
      '/teach/questions/new'
    );
  });
});

describe('the question editor', () => {
  it('writes a multiple choice question with its right answer, then opens it to be placed', async () => {
    const calls = fakeApi({
      '/api/v1/admin/questions': () => json(201, question()),
    });
    const { container } = withSession(<QuestionEditor mode="staff" />);

    await userEvent.type(screen.getByLabelText(/^Question/), 'Which of these is a compound?');
    await userEvent.type(screen.getByLabelText('Option 1'), 'Oxygen');
    await userEvent.type(screen.getByLabelText('Option 2'), 'Water');
    await userEvent.click(screen.getByLabelText('Option 2 is the right answer'));
    await userEvent.clear(screen.getByLabelText(/^Marks/));
    await userEvent.type(screen.getByLabelText(/^Marks/), '2');

    // The preview shows it as learners will see it.
    const preview = screen.getByRole('region', { name: 'How learners see it' });
    expect(within(preview).getByText('Which of these is a compound?')).toBeInTheDocument();
    expect(within(preview).getByText('2 marks')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Save question' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/staff/questions/q1'));
    // Blank option rows are left out; parts other kinds use are not sent.
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      type: 'MultipleChoice',
      stem: 'Which of these is a compound?',
      marks: 2,
      difficulty: 'Medium',
      explanation: null,
      gradingGuide: null,
      options: [
        { text: 'Oxygen', correct: false },
        { text: 'Water', correct: true },
      ],
      trueAnswer: null,
      acceptedAnswers: null,
      pairs: null,
      order: null,
    });
  });

  it("shows the API's reasons beside the parts that need fixing", async () => {
    fakeApi({
      '/api/v1/me/questions': () =>
        problem(400, 'validation', 'Check the question.', {
          pairs: ['Give from 2 to 10 pairs, with different prompts and different answers.'],
        }),
    });
    withSession(<QuestionEditor mode="teacher" />);

    await userEvent.click(screen.getByRole('combobox', { name: /Kind of question/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Matching' }));
    await userEvent.type(screen.getByLabelText(/^Question/), 'Match each mixture.');
    await userEvent.type(screen.getByLabelText('Prompt 1'), 'Sand and water');
    await userEvent.click(screen.getByRole('button', { name: 'Save question' }));

    expect(
      await screen.findByText(/Give from 2 to 10 pairs, with different prompts/)
    ).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('warns that an assessment uses the version, saves a new one, and places the question', async () => {
    const used = question(
      { versions: [{ number: 1, isLocked: true, createdAt: '2026-12-01T08:00:00Z' }] },
      { isLocked: true }
    );
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/curriculum/grades/7/subjects/integrated_science': () => json(200, outline),
      '/api/v1/admin/questions/q1': ({ method }) =>
        method === 'PUT'
          ? json(
              200,
              question(
                {
                  updatedAt: '2026-12-02T08:00:00Z',
                  versions: [
                    { number: 1, isLocked: true, createdAt: '2026-12-01T08:00:00Z' },
                    { number: 2, isLocked: false, createdAt: '2026-12-02T08:00:00Z' },
                  ],
                },
                { version: 2, stem: 'Which one of these is a compound?' }
              )
            )
          : json(200, used),
      '/api/v1/admin/questions/q1/classification': () =>
        json(
          200,
          question({
            classification: {
              ...empty,
              grades: [7],
              subjects: [{ code: 'integrated_science', name: 'Integrated Science' }],
            },
          })
        ),
    });
    withSession(<QuestionEditor mode="staff" id="q1" />);

    expect(await screen.findByText('An assessment uses this version')).toBeInTheDocument();
    expect(screen.getByText(/Saving changes makes version 2/)).toBeInTheDocument();
    const stem = screen.getByLabelText(/^Question/);
    await userEvent.clear(stem);
    await userEvent.type(stem, 'Which one of these is a compound?');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Saved as version 2/)).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Grade 7' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Integrated Science' }));
    await userEvent.click(
      await screen.findByRole('checkbox', { name: '1.1 Elements and Compounds' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save curriculum' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/classification'))?.body).toEqual({
        grades: [7],
        subjects: ['integrated_science'],
        topics: ['ss1'],
        objectives: [],
        tags: [],
      })
    );
  });

  it('archives a question after asking, and then keeps it read-only', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/questions/q1': () => json(200, question()),
      '/api/v1/admin/questions/q1/archive': () =>
        json(200, question({ status: 'Archived', updatedAt: '2026-12-02T08:00:00Z' })),
    });
    withSession(<QuestionEditor mode="staff" id="q1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Archive question' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive' })
    );

    expect(await screen.findByText('This question is archived')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/archive') && c.method === 'POST')).toBe(true);
    expect(screen.getByLabelText(/^Question/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Save/ })).not.toBeInTheDocument();
  });
});
