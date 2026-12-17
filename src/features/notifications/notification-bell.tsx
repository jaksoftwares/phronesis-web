'use client';

import { Bell } from 'lucide-react';
import NextLink from 'next/link';
import { useApi } from '@/lib/api/provider';

const UNREAD = '/api/v1/me/notifications/unread-count';

/** Top-bar bell: the unread count, checked each minute, opening the notification centre. */
export function NotificationBell() {
  const api = useApi();
  const unread = api.query.useQuery('get', UNREAD, undefined, {
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const count = Number(unread.data?.count ?? 0);
  const label = count > 0 ? `Notifications, ${count} unread` : 'Notifications';

  return (
    <NextLink
      href="/account/notifications"
      aria-label={label}
      title={label}
      className="text-ink-2 hover:bg-parchment-2 hover:text-ink relative inline-flex size-11 items-center justify-center rounded-md"
    >
      <Bell className="size-5" strokeWidth={1.75} aria-hidden="true" />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="bg-crimson text-on-crimson text-caption absolute top-1.5 right-1 min-w-5 rounded-full px-1.5 text-center leading-5 font-semibold"
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </NextLink>
  );
}
