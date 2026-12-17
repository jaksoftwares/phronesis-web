import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpcomingClassesCard } from '@/features/classes/upcoming-classes';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const session = {
  user: { id: 'l1', displayName: 'Amani Kamau', email: 'amani@example.co.ke' },
} as Session;

function show() {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        <UpcomingClassesCard />
      </SessionProvider>
    </ApiProvider>
  );
}

const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const booking = (title: string, startsIn: number, status = 'Scheduled', learner = 'l1') => ({
  id: title,
  title,
  status,
  learner: { userId: learner, name: 'Amani Kamau' },
  teacher: { userId: 't1', name: 'Grace Mutua' },
  startsAt: hours(startsIn),
  endsAt: hours(startsIn + 1),
});

const FEATURES = '/api/v1/features';
const BOOKINGS = '/api/v1/me/class-bookings';

describe("upcoming classes on the learner's home", () => {
  it('shows the next three, soonest first, and no one else’s', async () => {
    fakeApi({
      [FEATURES]: () => json(200, ['classes']),
      [BOOKINGS]: () =>
        json(200, [
          booking('Fourth', 96),
          booking('Second', 48, 'Requested'),
          booking('Happening now', -0.5),
          booking('Third', 72),
          booking('Finished', -5),
          booking('Cancelled', 24, 'Cancelled'),
          booking('For a sibling', 12, 'Scheduled', 'l2'),
        ]),
    });
    const { container } = show();
    const list = await screen.findByRole('list', { name: 'Upcoming classes' });
    expect(
      within(list)
        .getAllByRole('link')
        .map((a) => a.textContent)
    ).toEqual(['Happening now', 'Second', 'Third']);
    expect(screen.getByRole('link', { name: 'See all 4' })).toHaveAttribute(
      'href',
      '/learn/classes/bookings'
    );
    await expectNoA11yViolations(container);
  });

  it('stays away when there is nothing ahead, and asks nothing while classes are not released', async () => {
    let released: string[] = [];
    const calls = fakeApi({
      [FEATURES]: () => json(200, released),
      [BOOKINGS]: () => json(200, [booking('Finished', -5)]),
    });
    const first = show();
    await waitFor(() => expect(calls.some((c) => c.path === FEATURES)).toBe(true));
    expect(calls.some((c) => c.path === BOOKINGS)).toBe(false);
    first.unmount();

    released = ['classes'];
    const { container } = show();
    await waitFor(() => expect(calls.some((c) => c.path === BOOKINGS)).toBe(true));
    expect(container).toBeEmptyDOMElement();
  });
});
