import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { ClassDetail } from '@/features/classes/class-discovery';
import { MyClassBooking, MyClassSchedule } from '@/features/classes/my-classes';
import { nairobiDay } from '@/features/classes/classes';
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
  usePathname: () => '/learn/classes',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const mary: Session = {
  user: { id: 'g1', displayName: 'Mary Otieno', email: 'someone@example.test' },
  roles: [],
  permissions: [],
  surfaces: ['family', 'learn'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

function signedIn(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: mary }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const person = (userId: string, name: string) => ({ userId, name });

function booking(status: string, startsIn: number, extra: object = {}) {
  return {
    id: 'b1',
    sessionId: 's1',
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
    requestedAt: hours(-48),
    expiresAt: null,
    confirmedAt: hours(-40),
    usedCredit: true,
    freeCancellationUntil: hours(startsIn - 24),
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    creditReturned: false,
    lateCancellation: false,
    reschedules: 0,
    meetLink: status === 'Scheduled' ? 'https://meet.google.com/abc-defg-hij' : null,
    joinOpensAt: hours(startsIn - 0.25),
    attendance: status === 'Completed' ? 'Present' : null,
    attendanceMarkedAt: null,
    feedbackRating: null,
    feedbackComment: null,
    feedbackAt: null,
    teacherNoShow: false,
    sessionNotes: null,
    ...extra,
  };
}

const offering = {
  id: 'o1',
  kind: 'OneToOne',
  title: 'Fractions and decimals',
  description: 'Practice with fractions.',
  grade: 7,
  subject: { code: 'mathematics', name: 'Mathematics' },
  topics: [],
  capacity: 1,
  durationMinutes: 60,
  teacher: { userId: 't1', name: 'Grace Mutua' },
  materials: [],
  status: 'Published',
  publishedAt: '2026-12-01T08:00:00Z',
  archivedAt: null,
  createdAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-01T08:00:00Z',
};

describe('booking classes', () => {
  it('lets a guardian request a one-to-one time for their linked learner', async () => {
    const start = hours(30).replace(/:\d\d\.\d+Z$/, ':00Z');
    const calls = fakeApi({
      '/api/v1/classes/o1': () => json(200, offering),
      '/api/v1/classes/o1/times': () =>
        json(200, {
          offeringId: 'o1',
          durationMinutes: 60,
          timeZone: 'Africa/Nairobi',
          from: hours(0),
          to: hours(14 * 24),
          starts: [start],
        }),
      '/api/v1/me/linked-learners': () =>
        json(200, [
          {
            linkId: 'k1',
            status: 'Active',
            invitedEmail: null,
            expiresAt: null,
            learnerId: 'l1',
            name: 'Brian Otieno',
            admissionNumber: null,
            grade: 7,
            isMinor: true,
            relationship: 'Parent',
            isPrimaryPayer: true,
            visibility: 'Full',
          },
        ]),
      '/api/v1/classes/o1/bookings': () => json(200, booking('Requested', 30)),
    });
    const { container } = signedIn(<ClassDetail id="o1" area="family" />);

    await userEvent.click(
      await screen.findByRole('radio', {
        name: new RegExp(nairobiDay(start).slice(8, 10).replace(/^0/, '')),
      })
    );
    await userEvent.type(screen.getByLabelText(/^Note for the teacher/), 'Mixed numbers please.');
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Request this time' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        startsAt: start,
        sessionId: null,
        forLearnerId: 'l1',
        note: 'Mixed numbers please.',
      })
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith('/family/classes/bookings/b1'));
  });

  it('opens joining in the window and warns that a late cancellation keeps the credit', async () => {
    fakeApi({ '/api/v1/me/class-bookings': () => json(200, [booking('Scheduled', 0.1)]) });
    signedIn(<MyClassBooking id="b1" area="learn" />);

    expect(await screen.findByRole('button', { name: 'Join class' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel class' }));
    expect(
      within(await screen.findByRole('dialog')).getByText(/credit stays used/)
    ).toBeInTheDocument();
    // Too close to move.
    expect(screen.queryByRole('button', { name: 'Move to another time' })).toBeNull();
  });

  it('never mentions credits for a group class, which comes with the plan', async () => {
    fakeApi({
      '/api/v1/me/class-bookings': () =>
        json(200, [booking('Confirmed', 72, { kind: 'Group', usedCredit: false })]),
    });
    signedIn(<MyClassBooking id="b1" area="learn" />);

    expect(await screen.findByText(/Your place is booked/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel class' }));
    expect(
      within(await screen.findByRole('dialog')).getByText(/Your place is given up/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/credit/)).toBeNull();
  });

  it('takes feedback on an attended class and offers to report a missed one', async () => {
    const calls = fakeApi({
      '/api/v1/me/class-bookings': () => json(200, [booking('Completed', -2)]),
      '/api/v1/me/class-bookings/b1/feedback': () => json(200, booking('Completed', -2)),
    });
    signedIn(<MyClassBooking id="b1" area="learn" />);

    await userEvent.click(await screen.findByRole('radio', { name: '4: Good' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/feedback'))?.body).toEqual({
        rating: 4,
        comment: null,
      })
    );
    expect(screen.getByRole('button', { name: "The teacher didn't turn up" })).toBeInTheDocument();
  });

  it('lists classes coming up and shows them on the month calendar', async () => {
    fakeApi({ '/api/v1/me/class-bookings': () => json(200, [booking('Scheduled', 2)]) });
    const { container } = signedIn(<MyClassSchedule area="family" />);

    expect(await screen.findByText(/For Brian Otieno/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
    const day = await screen.findByRole('gridcell', { name: nairobiDay(hours(2)) });
    expect(within(day).getByRole('link', { name: /Fractions and decimals/ })).toHaveAttribute(
      'href',
      '/family/classes/bookings/b1'
    );
    await expectNoA11yViolations(container);
  });
});
