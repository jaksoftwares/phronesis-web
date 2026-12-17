'use client';

import { Video } from 'lucide-react';
import NextLink from 'next/link';
import { Card, CardBody, CardHeader, StatusPill } from '@/components/ui/display';
import { ErrorState } from '@/components/ui/states';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import { ACTIVE, BOOKING_STATUS, useNow } from './classes';

const SHOWN = 3;

/** The learner's next classes on their home page, soonest first. Shown only while there are any. */
export function UpcomingClassesCard() {
  const api = useApi();
  const { session } = useSession();
  const bookings = api.query.useQuery('get', '/api/v1/me/class-bookings', undefined, {
    enabled: useEnabledFeatures().has('classes'),
  });
  const now = useNow();
  // Someone who is also a guardian sees their learners' classes in the family area.
  const upcoming = (bookings.data ?? [])
    .filter(
      (b) =>
        b.learner.userId === session?.user.id &&
        ACTIVE.includes(b.status) &&
        Date.parse(b.endsAt) > now
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  if (!bookings.isError && upcoming.length === 0) return null;

  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Upcoming classes"
        action={
          <NextLink
            href="/learn/classes/bookings"
            className="text-body-s text-crimson font-semibold hover:underline"
          >
            {upcoming.length > SHOWN ? `See all ${upcoming.length}` : 'See your schedule'}
          </NextLink>
        }
      />
      <CardBody>
        {bookings.isError ? (
          <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
        ) : (
          <ul aria-label="Upcoming classes">
            {upcoming.slice(0, SHOWN).map((b) => (
              <li
                key={b.id}
                className="border-line flex flex-wrap items-center gap-3 border-b py-3 last:border-b-0"
              >
                <Video aria-hidden className="text-ink-3 size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <NextLink
                    href={`/learn/classes/bookings/${b.id}`}
                    className="text-body text-ink hover:text-crimson font-semibold hover:underline"
                  >
                    {b.title}
                  </NextLink>
                  <p className="text-body-s text-ink-3">
                    {formatDateTime(b.startsAt)} · With {b.teacher.name}
                  </p>
                </div>
                <StatusPill tone={BOOKING_STATUS[b.status].tone}>
                  {BOOKING_STATUS[b.status].label}
                </StatusPill>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
