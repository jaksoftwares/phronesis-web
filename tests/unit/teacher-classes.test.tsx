import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import {
  apiTime,
  fromNairobiInput,
  nairobiDay,
  toNairobiInput,
  windowText,
} from '@/features/classes/classes';
import { TeacherAvailability } from '@/features/classes/teacher-availability';
import { TeacherBookings } from '@/features/classes/teacher-bookings';
import { TeacherEarnings } from '@/features/classes/teacher-earnings';
import { TeacherSession } from '@/features/classes/teacher-sessions';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teach/classes',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const grace: Session = {
  user: { id: 't1', displayName: 'Grace Mutua', email: 'someone@example.test' },
  roles: [],
  permissions: ['teaching.classes'],
  surfaces: ['teach'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

function withTeacher(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: grace }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const person = (userId: string, name: string) => ({ userId, name });

function booking(id: string, status: string, startsIn: number, extra: object = {}) {
  return {
    id,
    sessionId: `s-${id}`,
    offeringId: 'o1',
    title: 'Fractions and decimals',
    kind: 'OneToOne',
    teacher: person('t1', 'Grace Mutua'),
    learner: person('l1', 'Brian Otieno'),
    bookedBy: person('g1', 'Mary Otieno'),
    startsAt: hours(startsIn),
    endsAt: hours(startsIn + 1),
    status,
    note: null,
    requestedAt: hours(-2),
    expiresAt: status === 'Requested' ? hours(20) : null,
    confirmedAt: null,
    usedCredit: true,
    freeCancellationUntil: hours(startsIn - 24),
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    creditReturned: false,
    lateCancellation: false,
    reschedules: 0,
    meetLink: null,
    joinOpensAt: hours(startsIn - 0.25),
    attendance: null,
    attendanceMarkedAt: null,
    feedbackRating: null,
    feedbackComment: null,
    feedbackAt: null,
    teacherNoShow: false,
    sessionNotes: null,
    ...extra,
  };
}

describe('class times in Nairobi', () => {
  it('reads and writes datetime inputs as Nairobi time, whatever the device zone', () => {
    expect(toNairobiInput('2026-12-15T13:00:00Z')).toBe('2026-12-15T16:00');
    expect(fromNairobiInput('2026-12-15T16:00')).toBe('2026-12-15T13:00:00.000Z');
    expect(fromNairobiInput('not a time')).toBeNull();
    expect(nairobiDay('2026-12-15T22:30:00Z')).toBe('2026-12-16');
  });

  it('shows a window ending at midnight as 24:00 and sends it as 00:00', () => {
    expect(windowText({ start: '18:00:00', end: '00:00:00' })).toBe('18:00–24:00');
    expect(apiTime('24:00')).toBe('00:00:00');
    expect(apiTime('09:15')).toBe('09:15:00');
  });
});

describe('teacher classes', () => {
  it('confirms a request and asks for a reason before declining one', async () => {
    const calls = fakeApi({
      '/api/v1/teacher/bookings': () =>
        json(200, [
          booking('b1', 'Requested', 48, { usedCredit: false }),
          booking('b2', 'Requested', 72, { usedCredit: false }),
        ]),
      '/api/v1/teacher/bookings/b1/confirm': () => json(200, booking('b1', 'Confirmed', 48)),
      '/api/v1/teacher/bookings/b2/decline': () => json(200, booking('b2', 'Cancelled', 72)),
    });
    const { container } = withTeacher(<TeacherBookings />);

    const confirms = await screen.findAllByRole('button', { name: 'Confirm' });
    expect(screen.getAllByText(/Booked by Mary Otieno/)).toHaveLength(2);
    await expectNoA11yViolations(container);
    await userEvent.click(confirms[0]!);
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/b1/confirm'))).toBe(true)
    );

    await userEvent.click(screen.getAllByRole('button', { name: 'Decline' })[1]!);
    const dialog = await screen.findByRole('dialog');
    const decline = within(dialog).getByRole('button', { name: 'Decline request' });
    expect(decline).toBeDisabled();
    // A request has not used a credit yet, so none comes back.
    expect(within(dialog).queryByText(/credit/)).not.toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/^Reason/), 'I am away that week.');
    await userEvent.click(decline);
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/b2/decline'))?.body).toEqual({
        reason: 'I am away that week.',
      })
    );
  });

  it.each([
    ['OneToOne', true],
    ['Group', false],
  ])('mentions a returned credit only when one was used (%s)', async (kind, usedCredit) => {
    fakeApi({
      '/api/v1/teacher/bookings': () =>
        json(200, [booking('b1', 'Confirmed', 48, { kind, usedCredit })]),
    });
    withTeacher(<TeacherBookings />);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel class' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/They are told by email/)).toBeVisible();
    expect(within(dialog).queryAllByText(/credit/)).toHaveLength(usedCredit ? 1 : 0);
  });

  it('saves a Meet link and marks attendance once the class has started', async () => {
    const started = booking('b1', 'Confirmed', -0.5);
    const detail = (link: string | null, marked = false) => ({
      session: {
        id: 's1',
        offeringId: 'o1',
        title: 'Fractions and decimals',
        kind: 'OneToOne',
        startsAt: started.startsAt,
        endsAt: started.endsAt,
        capacity: 1,
        seatsTaken: 1,
        meetLink: link,
        meetLinkSetAt: null,
      },
      notes: null,
      bookings: [marked ? { ...started, status: 'Completed', attendance: 'Present' } : started],
      joins: [],
    });
    let marked = false;
    const calls = fakeApi({
      '/api/v1/teacher/sessions/s1': () => json(200, detail(null, marked)),
      '/api/v1/teacher/sessions': () => json(200, []),
      '/api/v1/teacher/sessions/s1/meet-link': () => json(200, {}),
      '/api/v1/teacher/sessions/s1/attendance': () => {
        marked = true;
        return json(200, detail(null, true));
      },
    });
    withTeacher(<TeacherSession id="s1" />);

    expect(await screen.findByText(/Absent uses the learner's credit/)).toBeInTheDocument();
    await userEvent.type(
      await screen.findByLabelText(/^Meet link/),
      'https://meet.google.com/abc-defg-hij'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save link' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/meet-link'))?.body).toEqual({
        meetLink: 'https://meet.google.com/abc-defg-hij',
      })
    );

    await userEvent.click(screen.getByRole('combobox', { name: 'Attendance for Brian Otieno' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Present' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save attendance (1)' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/attendance'))?.body).toEqual({
        marks: [{ bookingId: 'b1', attendance: 'Present' }],
      })
    );
  });

  it('saves weekly hours in Nairobi time with the notice and horizon', async () => {
    const view = {
      timeZone: 'Africa/Nairobi',
      weekly: [{ day: 'Monday', window: { start: '16:00:00', end: '18:00:00' } }],
      overrides: [],
      blocks: [],
      minNoticeHours: 12,
      horizonDays: 28,
    };
    const calls = fakeApi({
      '/api/v1/teacher/availability': () => json(200, view),
      '/api/v1/teacher/availability/weekly': () => json(200, view),
    });
    withTeacher(<TeacherAvailability />);

    expect(await screen.findByLabelText('Monday: time 1 starts')).toHaveValue('16:00');
    await userEvent.click(screen.getByRole('button', { name: 'Add time on Tuesday' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly hours' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/weekly'))?.body).toEqual({
        weekly: [
          { day: 'Monday', window: { start: '16:00:00', end: '18:00:00' } },
          { day: 'Tuesday', window: { start: '09:00:00', end: '12:00:00' } },
        ],
        minNoticeHours: 12,
        horizonDays: 28,
      })
    );
  });

  it('shows what the teacher is owed and has been paid', async () => {
    fakeApi({
      '/api/v1/teacher/earnings': () =>
        json(200, {
          teacher: person('t1', 'Grace Mutua'),
          owed: 1200,
          pending: 1,
          paidTotal: 3000,
          lines: [
            {
              id: 'e1',
              sessionId: 's1',
              offeringId: 'o1',
              title: 'Fractions and decimals',
              kind: 'Session',
              classKind: 'OneToOne',
              sessionStartsAt: '2026-12-10T13:00:00Z',
              minutes: 60,
              learners: 1,
              gross: 1500,
              fee: 300,
              net: 1200,
              status: 'Earned',
              payoutId: null,
              note: null,
            },
          ],
          payouts: [],
        }),
    });
    withTeacher(<TeacherEarnings />);

    expect(
      await screen.findByText('KES 1,200', { selector: 'span.font-heading' })
    ).toBeInTheDocument();
    expect(screen.getByText('KES 3,000')).toBeInTheDocument();
    expect(screen.getByText(/waiting for finance to set rates/)).toBeInTheDocument();
    expect(screen.getByText('Owed')).toBeInTheDocument();
  });
});
