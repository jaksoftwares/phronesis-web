import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { ClassQuestions } from '@/features/classes/class-questions';
import type { Resource } from '@/features/content/content';
import { authorsLabel, TeamCard } from '@/features/content/team';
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
  usePathname: () => '/teach/resources/r1',
}));

beforeEach(() => {
  replace.mockClear();
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

function show(ui: ReactNode, userId = 'lead') {
  const session: Session = {
    user: { id: userId, displayName: 'Someone', email: 'someone@phronesis.test' },
    roles: ['teacher'],
    permissions: ['content.contribute', 'teaching.classes'],
    surfaces: ['teach', 'account'],
    pendingAgreements: [],
    profilesToComplete: [],
    mfa: { enabled: true, staffAccessNeedsSetUp: false },
  };
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const helper = { id: 'helper', name: 'Baraka Otieno', addedAt: '2026-12-10T08:00:00Z' };
const resource = {
  id: 'r1',
  title: 'Cells',
  status: 'Draft',
  author: { id: 'lead', name: 'Amina Ali' },
  coAuthors: [helper],
} as unknown as Resource;
const HISTORY = '/api/v1/me/resources/r1/contributions';
const history = [
  {
    person: { id: 'helper', name: 'Baraka Otieno' },
    action: 'content.file_upload',
    version: 1,
    at: '2026-12-11T08:00:00Z',
  },
];

describe('co-authors', () => {
  it('credits everyone, lead author first', () => {
    const author = { name: 'A' };
    expect(authorsLabel({ author, coAuthors: [] })).toBe('A');
    expect(authorsLabel({ author, coAuthors: [{ name: 'B' }] })).toBe('A and B');
    expect(authorsLabel({ author, coAuthors: [{ name: 'B' }, { name: 'C' }] })).toBe('A, B and C');
  });

  it('lets the lead author invite, and says why an address is refused', async () => {
    let refuse = true;
    const onSaved = vi.fn();
    const calls = fakeApi({
      [HISTORY]: () => json(200, history),
      '/api/v1/me/resources/r1/co-authors': () =>
        refuse
          ? problem(409, 'content.not_a_teacher', 'Co-authors must be active Phronesis teachers.')
          : json(200, resource),
    });
    const { container } = show(<TeamCard mode="teacher" resource={resource} onSaved={onSaved} />);
    expect(await screen.findByText(/added a file/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.type(screen.getByLabelText('Add a co-author'), 'x@phronesis.test');
    await userEvent.click(screen.getByRole('button', { name: 'Add co-author' }));
    expect(await screen.findByText(/must be active Phronesis teachers/)).toBeInTheDocument();
    expect(screen.getByLabelText('Add a co-author')).toHaveValue('x@phronesis.test');

    refuse = false;
    await userEvent.click(screen.getByRole('button', { name: 'Add co-author' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ email: 'x@phronesis.test' });
  });

  it('lets a co-author leave but not invite', async () => {
    const calls = fakeApi({
      [HISTORY]: () => json(200, history),
      '/api/v1/me/resources/r1/co-authors/helper': () => json(204),
    });
    show(<TeamCard mode="teacher" resource={resource} onSaved={vi.fn()} />, 'helper');
    expect(screen.queryByLabelText('Add a co-author')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/teach/resources'));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});

const QUESTIONS = '/api/v1/classes/c1/questions';
const question = {
  id: 'q1',
  askedBy: { id: 'l1', name: 'Njeri Mwangi' },
  askedAs: 'Learner',
  body: 'Do we need a calculator?',
  askedAt: '2026-12-14T08:00:00Z',
  answeredAt: null,
  mine: false,
  answers: [],
  hidden: null,
};
const answered = {
  ...question,
  id: 'q2',
  askedBy: { id: 'g1', name: 'Mary Otieno' },
  askedAs: 'Guardian',
  body: 'Is there homework?',
  answeredAt: '2026-12-14T10:00:00Z',
  answers: [
    {
      id: 'a1',
      author: { id: 't1', name: 'Amina Ali' },
      byStaff: false,
      body: 'Yes, exercise 4.',
      createdAt: '2026-12-14T10:00:00Z',
      hidden: null,
    },
  ],
};
const board = (myRole: string, questions: unknown[] = [question, answered]) => ({
  classId: 'c1',
  classTitle: 'Fractions',
  myRole,
  questions,
});

describe('class questions', () => {
  it('lets a learner ask, and keeps the question when it is refused', async () => {
    let refuse = true;
    const calls = fakeApi({
      [QUESTIONS]: ({ method }) =>
        method === 'GET'
          ? json(200, board('Learner'))
          : refuse
            ? problem(409, 'classes.too_many_questions', 'You have 5 questions waiting.')
            : json(200, question),
    });
    const { container } = show(<ClassQuestions id="c1" area="learn" />);
    const box = await screen.findByLabelText(/^Your question/);
    expect(screen.getByText('Yes, exercise 4.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Answer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hide/ })).not.toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.type(box, 'Which page?');
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/5 questions waiting/)).toBeInTheDocument();
    expect(box).toHaveValue('Which page?');

    refuse = false;
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(box).toHaveValue(''));
    expect(calls.findLast((c) => c.method === 'POST')?.body).toEqual({ body: 'Which page?' });
  });

  it('tells someone outside the class when questions open', async () => {
    fakeApi({ [QUESTIONS]: () => problem(404, 'classes.question_not_found', 'Not found') });
    show(<ClassQuestions id="c1" area="family" />);
    expect(await screen.findByText('You aren’t in this class')).toBeInTheDocument();
  });

  it('lets the teacher find what is waiting and answer it', async () => {
    const calls = fakeApi({
      [QUESTIONS]: () => json(200, board('Teacher')),
      [`${QUESTIONS}/q1/answers`]: () => json(200, question),
    });
    show(<ClassQuestions id="c1" area="teach" />);
    expect(await screen.findByText('1 question is waiting for an answer.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Waiting only' }));
    expect(screen.queryByText('Is there homework?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hide/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Answer Njeri Mwangi' }));
    await userEvent.type(screen.getByLabelText(/^Your answer/), 'No.');
    await userEvent.click(screen.getByRole('button', { name: 'Send answer' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/answers'))?.body).toEqual({ body: 'No.' })
    );
  });

  it('lets staff hide a question with a reason, and show a hidden one again', async () => {
    const hidden = { at: '2026-12-14T12:00:00Z', reason: 'Shares a phone number' };
    const calls = fakeApi({
      [QUESTIONS]: () => json(200, board('Staff', [question, { ...answered, hidden }])),
      '/api/v1/admin/class-questions/q1/moderation': () => json(200, question),
      '/api/v1/admin/class-questions/q2/moderation': () => json(200, answered),
    });
    const { container } = show(<ClassQuestions id="c1" area="staff" />);
    expect(await screen.findByText('Shares a phone number')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Hide question by Njeri Mwangi' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Hide question' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Off topic');
    await userEvent.click(confirm);
    await waitFor(() =>
      expect(calls.find((c) => c.path.includes('/q1/moderation'))?.body).toEqual({
        action: 'Hide',
        reason: 'Off topic',
      })
    );

    await userEvent.click(
      await screen.findByRole('button', { name: 'Show question by Mary Otieno again' })
    );
    await waitFor(() =>
      expect(calls.find((c) => c.path.includes('/q2/moderation'))?.body).toEqual({
        action: 'Show',
        reason: null,
      })
    );
  });
});
