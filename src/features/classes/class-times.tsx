'use client';

import { Alert, Skeleton } from '@/components/ui/display';
import { Select } from '@/components/ui/select';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { byDay } from './classes';

/** Start times open for a one-to-one class over the next two weeks, by Nairobi day. */
export function TimeChooser({
  offeringId,
  value,
  onChange,
  exclude,
}: {
  offeringId: string;
  value: string | null;
  onChange: (startsAt: string) => void;
  /** The time already held, so it isn't offered as a move. */
  exclude?: string;
}) {
  const api = useApi();
  const times = api.query.useQuery('get', '/api/v1/classes/{id}/times', {
    params: { path: { id: offeringId }, query: { days: 14 } },
  });

  if (times.isPending) return <Skeleton className="h-40 w-full" />;
  if (times.isError) return <Alert tone="danger">{userMessage(times.error)}</Alert>;
  const starts = times.data.starts.filter((s) => s !== exclude);
  if (starts.length === 0)
    return (
      <Alert tone="info">
        No open times in the next two weeks. The teacher&apos;s availability may be full.
      </Alert>
    );

  return (
    <div
      className="flex max-h-80 flex-col gap-4 overflow-y-auto pr-1"
      role="radiogroup"
      aria-label="Start time"
    >
      {byDay(starts, (s) => s).map(([day, list]) => (
        <div key={day} className="flex flex-col gap-2">
          <p className="text-body-s text-ink-2 font-semibold">{formatDate(list[0]!)}</p>
          <div className="flex flex-wrap gap-2">
            {list.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={value === s}
                aria-label={formatDateTime(s)}
                onClick={() => onChange(s)}
                className={cn(
                  'text-body-s rounded-md border px-3 py-1.5 font-semibold',
                  value === s
                    ? 'border-crimson bg-crimson text-on-crimson'
                    : 'border-line-strong bg-paper text-ink hover:bg-parchment-2'
                )}
              >
                {formatTime(s).replace(' EAT', '')}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Another open session of a group class. */
export function SessionChooser({
  offeringId,
  value,
  onChange,
  exclude,
}: {
  offeringId: string;
  value: string | null;
  onChange: (sessionId: string) => void;
  exclude?: string;
}) {
  const api = useApi();
  const sessions = api.query.useQuery('get', '/api/v1/classes/{id}/sessions', {
    params: { path: { id: offeringId } },
  });

  if (sessions.isPending) return <Skeleton className="h-11 w-full" />;
  if (sessions.isError) return <Alert tone="danger">{userMessage(sessions.error)}</Alert>;
  const open = sessions.data.filter(
    (s) => s.id !== exclude && s.status === 'Open' && Number(s.seatsLeft) > 0
  );
  if (open.length === 0)
    return <Alert tone="info">No other session of this class has a free seat.</Alert>;

  return (
    <Select
      aria-label="Session"
      value={value ?? undefined}
      placeholder="Choose a session"
      onValueChange={onChange}
      options={open.map((s) => ({
        value: s.id,
        label: `${formatDateTime(s.startsAt)} · ${Number(s.seatsLeft)} seats left`,
      }))}
    />
  );
}
