import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { AssessmentBuilder } from '@/features/assessments/assessment-builder';
import { FrozenAssessment } from '@/features/assessments/assessment-review';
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
  usePathname: () => '/staff/assessments/a1',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const staff: Session = {
  user: { id: 'cm', displayName: 'Wairimu Ndegwa', email: 'wairimu@phronesis.co.ke' },
  roles: ['content_manager'],
  permissions: ['content.manage', 'content.review'],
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

const row = (n: number, overrides: Record<string, unknown> = {}) => ({
  questionId: `q${n}`,
  reference: `Q00000${n}`,
  type: 'MultipleChoice',
  stem: `Question number ${n}?`,
  marks: n,
  difficulty: 'Easy',
  status: 'Active',
  currentVersion: 1,
  ...overrides,
});

function assessment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    reference: 'A000007',
    kind: 'TimedTest',
    resourceId: 'r1',
    resourceReference: 'R000042',
    title: 'Mixtures: timed test',
    resourceStatus: 'Draft',
    author: { id: 'cm', name: 'Wairimu Ndegwa' },
    instructions: null,
    settings: {
      timeLimitMinutes: 40,
      maxAttempts: 1,
      opensAt: null,
      closesAt: null,
      answerRelease: 'AfterClose',
      shuffleQuestions: true,
      shuffleOptions: true,
    },
    questions: [row(1), row(2)],
    totalMarks: 3,
    versions: [],
    ...overrides,
  };
}

const page = (data: unknown[]) => ({
  data,
  meta: { pagination: { page: 1, size: 10, totalItems: data.length, totalPages: 1 } },
});

describe('the assessment builder', () => {
  it('adds questions from the bank, puts them in order and saves the list', async () => {
    const calls = fakeApi({
      '/api/v1/admin/assessments/a1': () => json(200, assessment()),
      '/api/v1/admin/questions': () =>
        json(
          200,
          page([
            {
              id: 'q1',
              reference: 'Q000001',
              type: 'MultipleChoice',
              stem: 'Question number 1?',
              marks: 1,
              difficulty: 'Easy',
              status: 'Active',
              author: { id: 'cm', name: 'Wairimu Ndegwa' },
              grades: [7],
              subjectCodes: [],
              updatedAt: '2026-12-01T08:00:00Z',
            },
            {
              id: 'q3',
              reference: 'Q000003',
              type: 'Ordering',
              stem: 'Put the steps in order.',
              marks: 2,
              difficulty: 'Medium',
              status: 'Active',
              author: { id: 'cm', name: 'Wairimu Ndegwa' },
              grades: [7],
              subjectCodes: [],
              updatedAt: '2026-12-01T08:00:00Z',
            },
          ])
        ),
      '/api/v1/admin/assessments/a1/questions': () =>
        json(200, assessment({ questions: [row(3), row(1), row(2)], totalMarks: 6 })),
    });
    const { container } = withSession(<AssessmentBuilder mode="staff" id="a1" />);

    expect(await screen.findByText(/2 questions, 3 marks in all/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Add questions' }));
    const dialog = screen.getByRole('dialog');
    // One already in the assessment is shown as added and can't be picked again.
    expect(
      await within(dialog).findByRole('checkbox', { name: /Question number 1\?/ })
    ).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Put the steps in order/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add 1 question' }));

    expect(screen.getByText(/3 questions, 5 marks in all/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Move question 3 up' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move question 2 up' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save questions' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/questions') && c.method === 'PUT')?.body).toEqual({
        questions: ['q3', 'q1', 'q2'],
      })
    );
  });

  it('draws questions at random from those matching the filters, skipping ones already in it', async () => {
    const summary = (n: number) => ({
      id: `q${n}`,
      reference: `Q00000${n}`,
      type: 'MultipleChoice',
      stem: `Question number ${n}?`,
      marks: 1,
      difficulty: 'Easy',
      status: 'Active',
      author: { id: 'cm', name: 'Wairimu Ndegwa' },
      grades: [7],
      subjectCodes: [],
      updatedAt: '2026-12-01T08:00:00Z',
    });
    const calls = fakeApi({
      '/api/v1/admin/assessments/a1': () => json(200, assessment()),
      '/api/v1/reference': () => json(200, { counties: [], levels: [], grades: [] }),
      // q1 and q2 are already in the assessment; three others match.
      '/api/v1/admin/questions': () => json(200, page([1, 2, 3, 4, 5].map(summary))),
    });
    withSession(<AssessmentBuilder mode="staff" id="a1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Add questions' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('combobox', { name: /Difficulty/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Easy' }));
    const count = within(dialog).getByLabelText(/^Draw at random/);
    await userEvent.clear(count);
    await userEvent.type(count, '2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Draw questions' }));

    expect(await within(dialog).findByText(/2 drawn at random and ticked/)).toBeInTheDocument();
    const draw = calls.filter((c) => c.query.get('size') === '100');
    expect(draw.length).toBe(1);
    expect(draw[0]!.query.get('difficulty')).toBe('Easy');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add 2 questions' }));

    expect(screen.getByText(/4 questions, 5 marks in all/)).toBeInTheDocument();
    // Never one already in the assessment.
    expect(screen.getAllByRole('link', { name: 'Question number 1?' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Question number 2?' })).toHaveLength(1);
  });

  it('draws no more than are left', async () => {
    fakeApi({
      '/api/v1/admin/assessments/a1': () => json(200, assessment()),
      '/api/v1/reference': () => json(200, { counties: [], levels: [], grades: [] }),
      '/api/v1/admin/questions': () => json(200, page([])),
    });
    withSession(<AssessmentBuilder mode="staff" id="a1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Add questions' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Draw questions' }));
    expect(
      await within(dialog).findByText('No matching questions are left to draw.')
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Add 0 questions' })).toBeDisabled();
  });

  it("saves the settings and shows the API's reasons beside them", async () => {
    const calls = fakeApi({
      '/api/v1/admin/assessments/a1': () => json(200, assessment()),
      '/api/v1/admin/assessments/a1/settings': () =>
        problem(400, 'validation', 'Check the settings.', {
          answerRelease: ['Set a closing time, or show the answers after submitting or never.'],
        }),
    });
    withSession(<AssessmentBuilder mode="staff" id="a1" />);

    const limit = await screen.findByLabelText(/^Time limit/);
    await userEvent.clear(limit);
    await userEvent.type(limit, '45');
    await userEvent.type(screen.getByLabelText(/^Instructions/), 'Calculators are not allowed.');
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(await screen.findByText(/Set a closing time/)).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/settings'))?.body).toEqual({
      timeLimitMinutes: 45,
      maxAttempts: 1,
      opensAt: null,
      closesAt: null,
      answerRelease: 'AfterClose',
      shuffleQuestions: true,
      shuffleOptions: true,
      instructions: 'Calculators are not allowed.',
    });
  });

  it('keeps an assessment under review fixed', async () => {
    fakeApi({
      '/api/v1/me/assessments/a1': () =>
        json(
          200,
          assessment({
            resourceStatus: 'InReview',
            versions: [
              { number: 1, questions: 2, totalMarks: 3, createdAt: '2026-12-02T08:00:00Z' },
            ],
          })
        ),
    });
    withSession(<AssessmentBuilder mode="teacher" id="a1" />);

    expect(
      await screen.findByText("These questions and settings can't be changed now")
    ).toBeInTheDocument();
    expect(screen.getByText(/Version 1: 2 questions, 3 marks/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add questions' })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Time limit/)).toBeDisabled();
  });
});

describe('starting and reviewing an online assessment', () => {
  it('starts one from Content and opens it to choose questions', async () => {
    const calls = fakeApi({
      '/api/v1/features': () => json(200, ['assessments']),
      '/api/v1/admin/resources': () => json(200, page([])),
      '/api/v1/admin/assessments': () => json(201, assessment({ kind: 'TopicalExercise' })),
    });
    withSession(<ResourcesList mode="staff" />);

    await userEvent.click(await screen.findByRole('button', { name: 'New online assessment' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Title/), 'Mixtures: check yourself');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start assessment' }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/staff/assessments/a1'));
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      kind: 'TopicalExercise',
      title: 'Mixtures: check yourself',
      description: null,
    });
  });

  it('shows the assessment in the studio in place of a file, and no exam-paper details', async () => {
    fakeApi({
      '/api/v1/admin/resources/r1': () =>
        json(200, {
          id: 'r1',
          reference: 'R000042',
          type: 'Exam',
          title: 'Mixtures: timed test',
          description: null,
          status: 'Draft',
          author: { id: 'cm', name: 'Wairimu Ndegwa' },
          licence: {
            type: 'PhronesisOriginal',
            rightsHolder: 'Phronesis',
            reference: null,
            expiresOn: null,
          },
          access: { level: 'Premium', previewPages: null },
          featuredAt: null,
          exam: null,
          markingScheme: null,
          rightsEvidence: null,
          classification: { grades: [], subjects: [], topics: [], objectives: [], tags: [] },
          publishedVersion: null,
          versions: [
            {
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
              file: null,
              video: null,
              previewVideo: null,
              assessmentVersion: null,
            },
          ],
          comments: [],
          coAuthors: [],
          createdAt: '2026-12-02T08:00:00Z',
          updatedAt: '2026-12-02T08:00:00Z',
          assessmentId: 'a1',
        }),
      '/api/v1/admin/assessments/a1': () => json(200, assessment()),
      '/api/v1/reference': () => json(200, { counties: [], levels: [], grades: [] }),
    });
    withSession(<ResourceStudio mode="staff" id="r1" />);

    expect(
      await screen.findByText('Timed test: 2 questions, 3 marks, 40 minutes')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Questions and settings' })).toHaveAttribute(
      'href',
      '/staff/assessments/a1'
    );
    expect(screen.queryByRole('heading', { name: 'Document' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Exam details/ })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Kind of resource/ })).toBeDisabled();
  });

  it('shows reviewers every frozen question with its answer key', async () => {
    const content = (
      type: string,
      key: Record<string, unknown>,
      extra: Record<string, unknown> = {}
    ) => ({
      version: 2,
      type,
      stem: `A ${type} question`,
      marks: 2,
      difficulty: 'Easy',
      explanation: null,
      gradingGuide: null,
      key: { options: [], trueAnswer: null, acceptedAnswers: [], pairs: [], order: [], ...key },
      isLocked: true,
      ...extra,
    });
    const calls = fakeApi({
      '/api/v1/admin/content-review/r1/assessment': () =>
        json(200, {
          assessmentId: 'a1',
          number: 1,
          kind: 'TimedTest',
          instructions: 'No calculators.',
          settings: {
            timeLimitMinutes: 40,
            maxAttempts: 1,
            opensAt: null,
            closesAt: '2026-12-20T09:00:00Z',
            answerRelease: 'AfterClose',
            shuffleQuestions: true,
            shuffleOptions: false,
          },
          totalMarks: 4,
          questions: [
            {
              questionId: 'q1',
              reference: 'Q000001',
              marks: 2,
              content: content('MultipleChoice', {
                options: [
                  { id: 'o1', text: 'Oxygen', correct: false },
                  { id: 'o2', text: 'Water', correct: true },
                ],
              }),
            },
            {
              questionId: 'q2',
              reference: 'Q000002',
              marks: 2,
              content: content('LongAnswer', {}, { gradingGuide: 'One mark for each example.' }),
            },
          ],
        }),
    });
    const { container } = withSession(<FrozenAssessment resourceId="r1" version={1} />);

    expect(
      await screen.findByText(/Version 1, frozen when it was sent for review/)
    ).toBeInTheDocument();
    expect(screen.getByText('40 minutes')).toBeInTheDocument();
    expect(screen.getByText('After it closes')).toBeInTheDocument();
    expect(screen.getByLabelText('right answer').parentElement).toHaveTextContent('Water');
    expect(screen.getByText('One mark for each example.')).toBeInTheDocument();
    expect(calls[0]?.path).toBe('/api/v1/admin/content-review/r1/assessment');
    await expectNoA11yViolations(container);
  });
});
