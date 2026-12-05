import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import {
  AssignedLearnerProgress,
  LearnerDetail,
  LinkedLearnerProgress,
  LearnersList,
  MyLearners,
} from '@/features/learning/learners';
import { FamilyHome } from '@/features/people/family-home';
import { ApiProvider } from '@/lib/api/provider';
import type { Session, Surface } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/learners',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

function person(permissions: string[], surfaces: Surface[]): Session {
  return {
    user: { id: 'u1', displayName: 'Wanjiru Kamau', email: 'wanjiru@phronesis.co.ke' },
    roles: [],
    permissions,
    surfaces,
    pendingAgreements: [],
    profilesToComplete: [],
    mfa: { enabled: true, staffAccessNeedsSetUp: false },
  };
}

const admin = person(['learners.view_progress', 'learners.assign_teachers'], ['staff']);
const reviewer = person(['learners.view_progress'], ['staff']);
const teacher = person(['teaching.learners'], ['teach']);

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
  grades: [
    {
      number: 7,
      name: 'Grade 7',
      levelCode: 'jss',
      subjects: [
        { code: 'mathematics', name: 'Mathematics' },
        { code: 'english', name: 'English' },
        { code: 'integrated_science', name: 'Integrated Science' },
      ],
    },
  ],
};

const learner = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Brian Otieno',
  email: 'brian@example.test',
  admissionNumber: 'PH26-104233',
  grade: 7,
  subjectCodes: ['mathematics', 'english'],
  status: 'Active',
  teachersAssigned: 1,
};

const assignment = {
  id: 'as1',
  teacherUserId: 't1',
  teacherName: 'Grace Mutua',
  learnerId: learner.id,
  learnerName: learner.name,
  grade: 7,
  subjectCode: 'english',
  subjectName: 'English',
  assignedAt: '2026-11-20T08:00:00Z',
};

const report = {
  learnerId: learner.id,
  name: learner.name,
  grade: 7,
  subjects: [
    {
      code: 'mathematics',
      name: 'Mathematics',
      resourcesAvailable: 10,
      resourcesCompleted: 4,
      topicsAssessed: 1,
      masteryPercent: 75,
      assessmentsCompleted: 1,
      averageScorePercent: 75,
    },
  ],
  assessments: [],
  timeline: [],
};

const page = (data: unknown[]) => ({
  data,
  meta: { pagination: { page: 1, size: 20, totalItems: data.length, totalPages: 1 } },
});

describe('learners and their teachers', () => {
  it('finds learners by name, email or admission number, and by grade', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/learners': () => json(200, page([learner])),
    });
    const { container } = withSession(admin, <LearnersList />);

    expect(await screen.findByRole('link', { name: 'Brian Otieno' })).toHaveAttribute(
      'href',
      `/staff/learners/${learner.id}`
    );
    expect(screen.getByText('PH26-104233')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.type(screen.getByLabelText('Name, email or admission number'), 'PH26');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(calls.some((c) => c.query.get('search') === 'PH26')).toBe(true));
  });

  it('assigns a qualified teacher for one of the learner’s subjects', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      [`/api/v1/admin/learners/${learner.id}`]: () => json(200, learner),
      [`/api/v1/admin/learners/${learner.id}/progress`]: () => json(200, report),
      '/api/v1/admin/teacher-assignments': ({ method }) =>
        method === 'POST'
          ? json(200, {
              ...assignment,
              id: 'as2',
              subjectCode: 'mathematics',
              subjectName: 'Mathematics',
              teacherName: 'Peter Njoroge',
              teacherUserId: 't2',
            })
          : json(200, [assignment]),
      '/api/v1/admin/teacher-assignments/qualified-teachers': () =>
        json(200, [{ userId: 't2', name: 'Peter Njoroge', learnersAssigned: 3 }]),
    });
    const { container } = withSession(admin, <LearnerDetail id={learner.id} />);

    expect(await screen.findByRole('heading', { name: 'Brian Otieno' })).toBeInTheDocument();
    const teachers = await screen.findByRole('list', { name: 'Assigned teachers' });
    expect(within(teachers).getByText(/Grace Mutua/)).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Subjects' })).toBeInTheDocument();
    await expectNoA11yViolations(container);

    const form = screen.getByRole('form', { name: 'Assign a teacher' });
    expect(within(form).getByRole('combobox', { name: /Teacher/ })).toBeDisabled();
    await userEvent.click(within(form).getByRole('combobox', { name: /Subject/ }));
    expect(screen.queryByRole('option', { name: 'Integrated Science' })).toBeNull();
    await userEvent.click(screen.getByRole('option', { name: 'Mathematics' }));
    await userEvent.click(within(form).getByRole('combobox', { name: /Teacher/ }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Peter Njoroge · 3 learners' })
    );
    await userEvent.click(within(form).getByRole('button', { name: 'Assign teacher' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        teacherUserId: 't2',
        learnerId: learner.id,
        subjectCode: 'mathematics',
      })
    );
    const lookup = calls.find((c) => c.path.endsWith('/qualified-teachers'));
    expect(lookup?.query.get('subject')).toBe('mathematics');
    expect(lookup?.query.get('learner')).toBe(learner.id);
    expect(
      await screen.findByText('Peter Njoroge now teaches Brian Otieno Mathematics.')
    ).toBeInTheDocument();
  });

  it('ends an assignment after confirming', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      [`/api/v1/admin/learners/${learner.id}`]: () => json(200, learner),
      [`/api/v1/admin/learners/${learner.id}/progress`]: () => json(200, report),
      '/api/v1/admin/teacher-assignments': () => json(200, [assignment]),
      '/api/v1/admin/teacher-assignments/as1': () => json(200, true),
    });
    withSession(admin, <LearnerDetail id={learner.id} />);

    await userEvent.click(
      await screen.findByRole('button', { name: "End Grace Mutua's English assignment" })
    );
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'End assignment' })
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/as1'))).toBe(true)
    );
  });

  it('shows progress but not teachers to staff who can’t assign', async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      [`/api/v1/admin/learners/${learner.id}`]: () => json(200, learner),
      [`/api/v1/admin/learners/${learner.id}/progress`]: () => json(200, report),
    });
    withSession(reviewer, <LearnerDetail id={learner.id} />);

    expect(await screen.findByRole('list', { name: 'Subjects' })).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Assign a teacher' })).toBeNull();
  });

  it('lists a teacher’s learners with their subjects, and opens one’s progress', async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/teacher/learners': () =>
        json(200, [
          assignment,
          { ...assignment, id: 'as3', subjectCode: 'mathematics', subjectName: 'Mathematics' },
        ]),
      [`/api/v1/teacher/learners/${learner.id}/progress`]: () => json(200, report),
    });
    const { container, unmount } = withSession(teacher, <MyLearners />);

    const list = await screen.findByRole('list', { name: 'My learners' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByRole('link', { name: 'Brian Otieno' })).toHaveAttribute(
      'href',
      `/teach/learners/${learner.id}`
    );
    expect(within(list).getByText('English')).toBeInTheDocument();
    expect(within(list).getByText('Mathematics')).toBeInTheDocument();
    await expectNoA11yViolations(container);
    unmount();

    withSession(teacher, <AssignedLearnerProgress learnerId={learner.id} />);
    expect(await screen.findByRole('heading', { name: 'Brian Otieno' })).toBeInTheDocument();
    expect(screen.getByText('Mathematics')).toBeInTheDocument();
  });

  it('tells a teacher with no learners how they get them', async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/teacher/learners': () => json(200, []),
    });
    withSession(teacher, <MyLearners />);
    expect(await screen.findByText('No learners yet')).toBeInTheDocument();
  });

  it('lets a guardian open a linked learner’s progress only when the link allows it', async () => {
    const guardian = person(['guardian.progress', 'guardian.links'], ['family']);
    const link = (over: Record<string, unknown>) => ({
      linkId: 'k1',
      status: 'Active',
      invitedEmail: null,
      expiresAt: null,
      learnerId: learner.id,
      name: 'Brian Otieno',
      admissionNumber: 'PH26-104233',
      grade: 7,
      isMinor: true,
      relationship: 'Mother',
      isPrimaryPayer: true,
      visibility: { progress: true, attendance: true, payments: true },
      ...over,
    });
    fakeApi({
      '/api/v1/features': () => json(200, ['learning']),
      '/api/v1/me/linked-learners': () =>
        json(200, [
          link({}),
          link({
            linkId: 'k2',
            learnerId: '22222222-2222-4222-8222-222222222222',
            name: 'Akinyi Otieno',
            isMinor: false,
            visibility: { progress: false, attendance: true, payments: true },
          }),
        ]),
      '/api/v1/reference': () => json(200, reference),
      [`/api/v1/guardian/learners/${learner.id}/progress`]: () => json(200, report),
    });
    const { container, unmount } = withSession(guardian, <FamilyHome />);

    expect(
      await screen.findByRole('link', { name: "See Brian Otieno's progress" })
    ).toHaveAttribute('href', `/family/learners/${learner.id}`);
    expect(screen.getByText('Akinyi Otieno keeps their progress private.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Akinyi Otieno's progress/ })).toBeNull();
    await expectNoA11yViolations(container);
    unmount();

    withSession(guardian, <LinkedLearnerProgress learnerId={learner.id} />);
    expect(
      await screen.findByRole('heading', { name: "Brian Otieno's progress" })
    ).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Subjects' })).toBeInTheDocument();
  });
});
