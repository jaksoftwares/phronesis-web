import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { MyAnnouncement } from '@/features/notifications/announcements';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { NotificationCentre, NotificationSettings } from '@/features/notifications/notifications';
import { NewAnnouncement } from '@/features/notifications/staff-announcements';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/account/notifications',
}));

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'me', displayName: 'Njeri Mwangi', email: 'njeri@phronesis.test' },
  roles: ['admin'],
  permissions: ['announcements.manage'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function show(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const page = (data: unknown[]) => ({
  data,
  meta: { pagination: { page: 1, size: 25, totalItems: data.length, totalPages: 1 } },
});

const notice = {
  id: 'n1',
  event: 'classes.booking_confirmed',
  topic: 'Classes',
  title: 'Your class is confirmed',
  message: 'Fractions on Friday.',
  path: '/learn/classes/bookings/b1',
  createdAt: '2026-12-15T08:00:00Z',
  readAt: null,
};

describe('notifications', () => {
  it('names the unread count on the bell', async () => {
    fakeApi({ '/api/v1/me/notifications/unread-count': () => json(200, { count: 3 }) });
    show(<NotificationBell />);
    expect(await screen.findByRole('link', { name: 'Notifications, 3 unread' })).toHaveAttribute(
      'href',
      '/account/notifications'
    );
  });

  it('marks a notice read and opens what it is about', async () => {
    const calls = fakeApi({
      '/api/v1/me/notifications': () => json(200, page([notice])),
      '/api/v1/me/notifications/n1/read': () => json(200, notice),
    });
    const { container } = show(<NotificationCentre />);

    const item = await screen.findByRole('button', { name: /Your class is confirmed/ });
    await expectNoA11yViolations(container);
    await userEvent.click(item);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/learn/classes/bookings/b1'));
    expect(calls.some((c) => c.path.endsWith('/n1/read') && c.method === 'POST')).toBe(true);
  });

  it('still opens the page when marking read fails', async () => {
    fakeApi({
      '/api/v1/me/notifications': () => json(200, page([notice])),
      '/api/v1/me/notifications/n1/read': () => problem(500, 'common.failure', 'Something failed'),
    });
    show(<NotificationCentre />);
    await userEvent.click(await screen.findByRole('button', { name: /Your class is confirmed/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/learn/classes/bookings/b1'));
  });

  it('saves only the topics that changed, and locks the ones that always email', async () => {
    const preferences = {
      sms: false,
      topics: [
        { topic: 'Account', email: 'Immediately', locked: true },
        { topic: 'Classes', email: 'Immediately', locked: false },
        { topic: 'Store', email: 'Immediately', locked: false },
      ],
    };
    const calls = fakeApi({
      '/api/v1/me/notification-preferences': () => json(200, preferences),
    });
    const { container } = show(<NotificationSettings />);

    expect(await screen.findByRole('combobox', { name: 'Email for Account' })).toBeDisabled();
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('combobox', { name: 'Email for Classes' }));
    await userEvent.click(await screen.findByRole('option', { name: 'One email a day' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
        topics: [{ topic: 'Classes', email: 'DailyDigest' }],
      })
    );
  });
});

describe('announcements', () => {
  it('explains when an announcement has been taken down', async () => {
    fakeApi({
      '/api/v1/me/announcements/a1/read': () =>
        problem(404, 'announcements.not_found', 'There is no such announcement.'),
    });
    show(<MyAnnouncement id="a1" />);
    expect(await screen.findByText('This announcement is no longer showing')).toBeInTheDocument();
  });

  it('saves a new announcement, shows its reach and publishes it', async () => {
    const saved = {
      id: 'a1',
      title: 'Holiday hours',
      body: 'We close on Friday.',
      groups: ['Learners'],
      grades: [],
      classId: null,
      classTitle: null,
      status: 'Draft',
      publishAt: null,
      publishedAt: null,
      showUntil: null,
      withdrawnAt: null,
      createdAt: '2026-12-15T08:00:00Z',
      updatedAt: '2026-12-15T08:00:00Z',
      recipients: 0,
      read: 0,
    };
    const calls = fakeApi({
      '/api/v1/features': () => json(200, ['messaging']),
      '/api/v1/admin/announcements': () => json(201, saved),
      '/api/v1/admin/announcements/audience': () => json(200, { count: 42 }),
      '/api/v1/admin/announcements/a1/publish': () =>
        json(200, { ...saved, status: 'Published', publishedAt: '2026-12-15T08:01:00Z' }),
    });
    const { container } = show(<NewAnnouncement />);

    await userEvent.type(screen.getByLabelText(/^Title/), 'Holiday hours');
    await userEvent.type(screen.getByLabelText(/^Message/), 'We close on Friday.');
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Learners' }));
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('It reaches 42 people today.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publish now' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/staff/announcements/a1'));
    expect(
      calls.find((c) => c.path === '/api/v1/admin/announcements' && c.method === 'POST')?.body
    ).toEqual({
      title: 'Holiday hours',
      body: 'We close on Friday.',
      groups: ['Learners'],
      grades: [],
      classId: null,
      showUntil: null,
    });
    expect(calls.find((c) => c.path.endsWith('/publish'))?.body).toEqual({ publishAt: null });
  });
});
