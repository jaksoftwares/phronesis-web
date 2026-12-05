import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { GradeAnswer, GradingQueue } from '@/features/assessments/grading';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/grading',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const reviewer: Session = {
  user: { id: 'ar', displayName: 'Achieng Odhiambo', email: 'achieng@phronesis.co.ke' },
  roles: ['academic_reviewer'],
  permissions: ['content.review', 'assessments.grade'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: reviewer }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const waiting = (n: number) => ({
  attemptId: `a${n}`,
  attemptReference: `T00000${n}`,
  questionId: `q${n}`,
  assessment: 'Mixtures: timed test',
  question: 'Explain the difference between a mixture and a compound.',
  marks: 3,
  submittedAt: '2026-12-03T09:00:00Z',
});

const page = (data: unknown[]) => ({
  data,
  meta: { pagination: { page: 1, size: 20, totalItems: data.length, totalPages: 1 } },
});

function answer(overrides: Record<string, unknown> = {}) {
  return {
    attemptId: 'a1',
    attemptReference: 'T000001',
    questionId: 'q1',
    assessment: 'Mixtures: timed test',
    type: 'LongAnswer',
    stem: 'Explain the difference between a mixture and a compound.',
    marks: 3,
    gradingGuide: '1 mark: a mixture is not chemically joined.',
    explanation: null,
    key: { options: [], trueAnswer: null, acceptedAnswers: [], pairs: [], order: [] },
    response: { text: 'In a mixture the parts are not joined.' },
    score: null,
    feedback: null,
    graded: false,
    ...overrides,
  };
}

describe('marking', () => {
  it('lists answers waiting for a mark without naming learners', async () => {
    fakeApi({ '/api/v1/admin/grading': () => json(200, page([waiting(1)])) });
    const { container } = withSession(<GradingQueue />);

    expect(await screen.findByRole('link', { name: /Explain the difference/ })).toHaveAttribute(
      'href',
      '/staff/grading/a1/q1'
    );
    expect(screen.getByText('T000001')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('says when nothing is waiting', async () => {
    fakeApi({ '/api/v1/admin/grading': () => json(200, page([])) });
    withSession(<GradingQueue />);
    expect(await screen.findByText('Nothing to mark')).toBeInTheDocument();
  });

  it('marks in half marks, with feedback, then opens the next answer', async () => {
    const calls = fakeApi({
      '/api/v1/admin/grading/a1/q1': ({ method }) =>
        json(200, method === 'PUT' ? answer({ score: 1.5, graded: true }) : answer()),
      '/api/v1/admin/grading': () => json(200, page([waiting(2)])),
    });
    const { container } = withSession(<GradeAnswer attemptId="a1" questionId="q1" />);

    expect(await screen.findByText('In a mixture the parts are not joined.')).toBeInTheDocument();
    expect(screen.getByText('1 mark: a mixture is not chemically joined.')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    const marks = screen.getByLabelText(/^Marks/);
    await userEvent.type(marks, '1.3');
    await userEvent.click(screen.getByRole('button', { name: 'Save mark and go to the next' }));
    expect(screen.getByText('Give from 0 to 3 marks, in half marks.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);

    await userEvent.clear(marks);
    await userEvent.type(marks, '1.5');
    await userEvent.type(screen.getByLabelText(/^Feedback/), 'Give an example of each.');
    await userEvent.click(screen.getByRole('button', { name: 'Save mark and go to the next' }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/staff/grading/a2/q2'));
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      score: 1.5,
      feedback: 'Give an example of each.',
    });
  });

  it('goes back to the list after the last answer, and lets a mark be changed', async () => {
    const calls = fakeApi({
      '/api/v1/admin/grading/a1/q1': () =>
        json(200, answer({ score: 2, feedback: 'Good.', graded: true })),
      '/api/v1/admin/grading': () => json(200, page([])),
    });
    withSession(<GradeAnswer attemptId="a1" questionId="q1" />);

    expect(await screen.findByText('Marked 2/3')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Marks/)).toHaveValue(2);
    const marks = screen.getByLabelText(/^Marks/);
    await userEvent.clear(marks);
    await userEvent.type(marks, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Save the new mark' }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/staff/grading'));
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ score: 3, feedback: 'Good.' });
  });
});
