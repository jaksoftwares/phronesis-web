import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { MyWork } from '@/features/learning/assigned-work';
import { Dashboard } from '@/features/learning/workspace';
import { ApiProvider } from '@/lib/api/provider';
import type { Session, Surface } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teach/work',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

function person(name: string, permissions: string[], surfaces: Surface[]): Session {
  return {
    user: { id: 'u1', displayName: name, email: 'someone@example.test' },
    roles: [],
    permissions,
    surfaces,
    pendingAgreements: [],
    profilesToComplete: [],
    mfa: { enabled: false, staffAccessNeedsSetUp: false },
  };
}

function withSession(session: Session, ui: ReactNode) {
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
  levels: [],
  grades: [{ number: 7, name: 'Grade 7', levelCode: 'jss', subjects: [] }],
};

const assignment = (learnerId: string, learnerName: string) => ({
  id: `as-${learnerId}`,
  teacherUserId: 't1',
  teacherName: 'Grace Mutua',
  learnerId,
  learnerName,
  grade: 7,
  subjectCode: 'mathematics',
  subjectName: 'Mathematics',
  assignedAt: '2026-11-20T08:00:00Z',
});

const resource = {
  id: 'r1',
  reference: 'R000042',
  type: 'TopicalQuestions',
  title: 'Fractions check',
  access: 'Free',
  grades: [7],
  subjectCodes: ['mathematics'],
};

const setWork = {
  id: 'w1',
  resourceId: 'r1',
  reference: 'R000042',
  type: 'TopicalQuestions',
  title: 'Fractions check',
  subjectCode: 'mathematics',
  subjectName: 'Mathematics',
  grade: 7,
  note: 'Try it twice.',
  dueAt: '2027-01-10T15:00:00Z',
  setAt: '2026-12-05T08:00:00Z',
  learners: [
    { learnerId: 'l1', name: 'Brian Otieno', state: 'Done', scorePercent: 80 },
    { learnerId: 'l2', name: 'Akinyi Wanjala', state: 'NotStarted', scorePercent: null },
  ],
};

describe('assigned work', () => {
  it('lets a teacher set a resource for some of their learners, with a due date and note', async () => {
    let work: unknown[] = [];
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/teacher/learners': () =>
        json(200, [assignment('l1', 'Brian Otieno'), assignment('l2', 'Akinyi Wanjala')]),
      '/api/v1/teacher/work': ({ method }) => {
        if (method === 'POST') {
          work = [setWork];
          return json(200, setWork);
        }
        return json(200, work);
      },
      '/api/v1/teacher/work/resources': () =>
        json(200, {
          data: [resource],
          meta: { pagination: { page: 1, size: 20, totalItems: 1, totalPages: 1 } },
        }),
    });
    const teacher = person('Grace Mutua', ['teaching.learners'], ['teach']);
    withSession(teacher, <MyWork />);

    await userEvent.click(await screen.findByRole('button', { name: 'Set work' }));
    const dialog = await screen.findByRole('dialog');
    // One class, so it's chosen with every learner ticked.
    expect(within(dialog).getByRole('checkbox', { name: 'Brian Otieno' })).toBeChecked();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Akinyi Wanjala' }));
    await userEvent.click(await within(dialog).findByRole('radio', { name: /Fractions check/ }));
    await userEvent.type(within(dialog).getByLabelText(/^Note for learners/), 'Try it twice.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set work' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        resourceId: 'r1',
        subjectCode: 'mathematics',
        learnerIds: ['l1'],
        note: 'Try it twice.',
        dueAt: null,
      })
    );
    const lookup = calls.find((c) => c.path.endsWith('/resources'));
    expect([lookup?.query.get('grade'), lookup?.query.get('subject')]).toEqual([
      '7',
      'mathematics',
    ]);
    expect(await screen.findByText('1 of 2 done')).toBeInTheDocument();
  });

  it('shows how each learner is getting on, and withdraws work after confirming', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/teacher/learners': () => json(200, [assignment('l1', 'Brian Otieno')]),
      '/api/v1/teacher/work': () => json(200, [setWork]),
      '/api/v1/teacher/work/w1': () => json(200, true),
    });
    const { container } = withSession(
      person('Grace Mutua', ['teaching.learners'], ['teach']),
      <MyWork />
    );

    const learners = await screen.findByRole('list', { name: 'Learners set Fractions check' });
    expect(within(learners).getByText('80%')).toBeInTheDocument();
    expect(within(learners).getByText('Not started')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Withdraw Fractions check' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Withdraw' })
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/w1'))).toBe(true)
    );
  });

  it('tells a teacher with no learners that staff assign them first', async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/teacher/learners': () => json(200, []),
      '/api/v1/teacher/work': () => json(200, []),
    });
    withSession(person('Grace Mutua', ['teaching.learners'], ['teach']), <MyWork />);
    expect(await screen.findByText('No learners yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set work' })).toBeNull();
  });

  it('puts work set by teachers on the learner’s home, with what is overdue', async () => {
    fakeApi({
      '/api/v1/me/learning': () =>
        json(200, {
          continueLearning: [],
          recentlyViewed: [],
          recentAttempts: [],
          subjects: [],
          bookmarks: 0,
        }),
      '/api/v1/me/learning/assigned-work': () =>
        json(200, [
          {
            id: 'w2',
            resourceId: 'r2',
            reference: 'R000043',
            type: 'Notes',
            title: 'Fractions notes',
            subjectCode: 'mathematics',
            subjectName: 'Mathematics',
            teacherName: 'Grace Mutua',
            note: 'Read before Friday.',
            dueAt: '2026-01-02T15:00:00Z',
            setAt: '2025-12-20T08:00:00Z',
            state: 'Started',
            scorePercent: null,
          },
        ]),
    });
    const { container } = withSession(
      person('Brian Otieno', ['learning.workspace'], ['learn']),
      <Dashboard />
    );

    const list = await screen.findByRole('list', { name: 'Assigned work' });
    expect(within(list).getByRole('link', { name: 'Fractions notes' })).toHaveAttribute(
      'href',
      '/learn/library/r2'
    );
    expect(within(list).getByText(/from Grace Mutua/)).toBeInTheDocument();
    expect(within(list).getByText('Read before Friday.')).toBeInTheDocument();
    expect(within(list).getByText('Overdue')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });
});
