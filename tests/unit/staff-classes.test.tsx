import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { nairobiDay } from '@/features/classes/classes';
import { StaffClassEditor } from '@/features/classes/staff-classes';
import { StaffEarnings, StaffTeacherEarnings } from '@/features/classes/staff-earnings';
import { ClassIncident } from '@/features/classes/staff-incidents';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/classes',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const joan: Session = {
  user: { id: 'a1', displayName: 'Joan Wekesa', email: 'someone@example.test' },
  roles: [],
  permissions: ['classes.manage', 'safeguarding.incidents', 'earnings.manage'],
  surfaces: ['staff'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

function asStaff(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: joan }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const person = (userId: string, name: string) => ({ userId, name });
const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

const reference = {
  counties: [],
  levels: [],
  grades: [
    {
      number: 7,
      name: 'Grade 7',
      levelCode: 'jss',
      subjects: [{ code: 'mathematics', name: 'Mathematics' }],
    },
  ],
};

const group = {
  id: 'o1',
  kind: 'Group',
  title: 'Fractions bootcamp',
  description: null,
  grade: 7,
  subject: { code: 'mathematics', name: 'Mathematics' },
  topics: [],
  capacity: 20,
  durationMinutes: 60,
  teacher: person('t1', 'Grace Mutua'),
  materials: [],
  status: 'Published',
  publishedAt: '2026-12-01T08:00:00Z',
  archivedAt: null,
  createdAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-01T08:00:00Z',
};

describe('staff classes', () => {
  it('schedules a group session in Nairobi time and saves a change of teacher', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/classes/o1': () => json(200, group),
      '/api/v1/admin/classes/o1/sessions': ({ method }) =>
        method === 'POST' ? json(200, {}) : json(200, []),
      '/api/v1/admin/classes/teachers/t1/availability': () =>
        json(200, {
          timeZone: 'Africa/Nairobi',
          weekly: [{ day: 'Saturday', window: { start: '09:00:00', end: '12:00:00' } }],
          overrides: [],
          blocks: [],
          minNoticeHours: 12,
          horizonDays: 28,
        }),
      '/api/v1/admin/classes/teachers': () =>
        json(200, [person('t1', 'Grace Mutua'), person('t2', 'Peter Kamau')]),
      '/api/v1/curriculum/grades/7/subjects/mathematics': () =>
        json(200, { gradeName: 'Grade 7', subjectName: 'Mathematics', strands: [] }),
    });
    const { container } = asStaff(<StaffClassEditor id="o1" />);

    expect(await screen.findByText(/Sat 09:00–12:00/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^New session starts/), '2027-01-09T09:00');
    await userEvent.click(screen.getByRole('button', { name: 'Schedule session' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/sessions'))?.body).toEqual({
        startsAt: '2027-01-09T06:00:00.000Z',
      })
    );
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('combobox', { name: /^Teacher/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Peter Kamau' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
        kind: 'Group',
        capacity: 20,
        teacherUserId: 't2',
      })
    );
  });

  it('upholds a missed class with a note', async () => {
    const incident = {
      id: 'i1',
      kind: 'TeacherNoShow',
      status: 'Open',
      sessionId: 's1',
      offeringId: 'o1',
      title: 'Fractions bootcamp',
      sessionStartsAt: hours(-3),
      teacher: person('t1', 'Grace Mutua'),
      bookingId: 'b1',
      raisedByPerson: person('g1', 'Mary Otieno'),
      raisedBy: 'Learner',
      description: 'Nobody came.',
      raisedAt: hours(-2),
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
    };
    const calls = fakeApi({
      '/api/v1/admin/class-incidents/i1': () => json(200, { incident, bookings: [], joins: [] }),
      '/api/v1/admin/class-incidents/i1/resolve': () =>
        json(200, { incident: { ...incident, status: 'Upheld' }, bookings: [], joins: [] }),
    });
    asStaff(<ClassIncident id="i1" />);

    expect(await screen.findByText(/no record of the teacher opening/)).toBeInTheDocument();
    // A group class uses no credits, so none are promised back.
    expect(screen.queryByText(/credit back/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Uphold' }));
    await userEvent.type(screen.getByLabelText(/^Note/), 'Teacher confirmed they missed it.');
    await userEvent.click(screen.getByRole('button', { name: 'Resolve incident' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/resolve'))?.body).toEqual({
        upheld: true,
        note: 'Teacher confirmed they missed it.',
      })
    );
  });

  it('sets the first rate card', async () => {
    const calls = fakeApi({
      '/api/v1/admin/earnings/rates': ({ method }) =>
        json(
          200,
          method === 'PUT' ? { current: null, history: [] } : { current: null, history: [] }
        ),
      '/api/v1/admin/earnings/teachers': () => json(200, []),
    });
    asStaff(<StaffEarnings />);

    await userEvent.click(await screen.findByRole('button', { name: 'Set rates' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^One-to-one, per hour/), '1000');
    await userEvent.type(within(dialog).getByLabelText(/^Group, per hour/), '600');
    await userEvent.type(within(dialog).getByLabelText(/^Group, per learner per hour/), '50');
    await userEvent.type(within(dialog).getByLabelText(/^Platform fee/), '20');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set rates' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
        oneToOnePerHour: 1000,
        groupPerHour: 600,
        groupPerLearnerHour: 50,
        platformFeePercent: 20,
      })
    );
  });

  it('records a payout with its reference and dates', async () => {
    const summary = {
      teacher: person('t1', 'Grace Mutua'),
      owed: 1200,
      pending: 0,
      paidTotal: 0,
      lines: [],
      payouts: [],
    };
    const calls = fakeApi({
      '/api/v1/admin/earnings/teachers/t1': () => json(200, summary),
      '/api/v1/admin/earnings/teachers/t1/payouts': () => json(200, { ...summary, owed: 0 }),
      '/api/v1/admin/earnings/teachers': () => json(200, []),
    });
    asStaff(<StaffTeacherEarnings teacherUserId="t1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Record a payout' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Payment reference/), 'SLK4H7Q2XP');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record payout' }));
    const today = nairobiDay(new Date());
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/payouts'))?.body).toEqual({
        through: today,
        paidOn: today,
        reference: 'SLK4H7Q2XP',
        note: null,
      })
    );
  });
});
