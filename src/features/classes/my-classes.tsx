'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Video } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { RadioGroup } from '@/components/ui/choice';
import { ConfirmDialog, Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menu';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { BlockTeacherButton } from '@/features/safeguarding/my-safety';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime, formatTime } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import { cn } from '@/lib/utils';
import type { ClassArea } from './class-discovery';
import { questionsHref } from './class-questions';
import { SessionChooser, TimeChooser } from './class-times';
import {
  ACTIVE,
  ATTENDANCE,
  BOOKING_STATUS,
  CLASS_KINDS,
  nairobiDay,
  useNow,
  WEEK,
  type ClassBooking,
} from './classes';

const MINE = '/api/v1/me/class-bookings';
const HOUR = 3_600_000;
const MINUTE = 60_000;
const MAX_MOVES = 2;
const FEEDBACK_DAYS = 14;
/** Bookings that give a place in the class, and so in its questions. */
const PLACED: readonly ClassBooking['status'][] = [
  'Confirmed',
  'Scheduled',
  'Completed',
  'NoShow',
  'Excused',
];

function useMine() {
  const api = useApi();
  return api.query.useQuery('get', MINE);
}

function useRefresh() {
  const api = useApi();
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: api.query.queryOptions('get', MINE).queryKey });
}

/** Learn or Family → schedule: booked classes as a list or a month calendar. */
export function MyClassSchedule({ area }: { area: ClassArea }) {
  const bookings = useMine();
  const now = new Date(useNow()).toISOString();
  const all = bookings.data ?? [];
  const upcoming = all
    .filter((b) => ACTIVE.includes(b.status) && b.endsAt > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = all.filter((b) => !upcoming.includes(b));

  return (
    <>
      <PageHeader
        title={area === 'family' ? 'Booked classes' : 'My schedule'}
        description="Classes booked and requested, in Nairobi time (EAT). Open a class to join it, move it or cancel it."
        actions={
          <Button asChild>
            <NextLink href={`/${area}/classes`}>Find a class</NextLink>
          </Button>
        }
      />
      {bookings.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : bookings.isError ? (
        <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState
          title="No classes booked"
          action={
            <Button asChild>
              <NextLink href={`/${area}/classes`}>Find a class</NextLink>
            </Button>
          }
        >
          Book a live class with one of our teachers.
        </EmptyState>
      ) : (
        <Tabs defaultValue="list" className="max-w-4xl">
          <TabsList>
            <TabsTrigger value="list">List</TabsTrigger>
            <TabsTrigger value="calendar">Calendar</TabsTrigger>
          </TabsList>
          <TabsContent value="list" className="flex flex-col gap-6">
            <section className="mt-4 flex flex-col gap-2">
              <h2 className="text-h3 text-ink font-bold">Coming up</h2>
              {upcoming.length === 0 ? (
                <p className="text-body-s text-ink-3">Nothing booked ahead.</p>
              ) : (
                <BookingRows bookings={upcoming} area={area} />
              )}
            </section>
            {past.length > 0 ? (
              <section className="flex flex-col gap-2">
                <h2 className="text-h3 text-ink font-bold">Past and cancelled</h2>
                <BookingRows bookings={past} area={area} />
              </section>
            ) : null}
          </TabsContent>
          <TabsContent value="calendar">
            <MonthCalendar bookings={all.filter((b) => b.status !== 'Cancelled')} area={area} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function BookingRows({ bookings, area }: { bookings: ClassBooking[]; area: ClassArea }) {
  return (
    <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
      {bookings.map((b) => (
        <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-col gap-1">
            <TextLink
              href={`/${area}/classes/bookings/${b.id}`}
              className="text-body font-semibold"
            >
              {b.title}
            </TextLink>
            <p className="text-body-s text-ink-2">
              {formatDateTime(b.startsAt)} · With {b.teacher.name}
              {area === 'family' ? ` · For ${b.learner.name}` : ''}
            </p>
          </div>
          <StatusPill tone={BOOKING_STATUS[b.status].tone}>
            {BOOKING_STATUS[b.status].label}
          </StatusPill>
        </li>
      ))}
    </ul>
  );
}

/** "2026-12" for the month a Nairobi day falls in, moved by some months. */
function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

const MONTH_NAME = new Intl.DateTimeFormat('en-KE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function MonthCalendar({ bookings, area }: { bookings: ClassBooking[]; area: ClassArea }) {
  const today = nairobiDay(new Date(useNow()));
  const [month, setMonth] = useState(today.slice(0, 7));
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Monday-first offset of the 1st.
  const lead = (first.getUTCDay() + 6) % 7;
  const byDay = new Map<string, ClassBooking[]>();
  for (const b of [...bookings].sort((a, c) => a.startsAt.localeCompare(c.startsAt))) {
    const day = nairobiDay(b.startsAt);
    byDay.set(day, [...(byDay.get(day) ?? []), b]);
  }
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <IconButton
          variant="neutral"
          size="sm"
          label="Previous month"
          icon={<ChevronLeft aria-hidden="true" />}
          onClick={() => setMonth(shiftMonth(month, -1))}
        />
        <h2 className="text-h3 text-ink font-bold" aria-live="polite">
          {MONTH_NAME.format(first)}
        </h2>
        <IconButton
          variant="neutral"
          size="sm"
          label="Next month"
          icon={<ChevronRight aria-hidden="true" />}
          onClick={() => setMonth(shiftMonth(month, 1))}
        />
      </div>
      <div className="border-line grid grid-cols-7 overflow-hidden rounded-lg border" role="grid">
        <div role="row" className="contents">
          {WEEK.map((d) => (
            <div
              key={d}
              role="columnheader"
              className="bg-parchment-2 text-caption text-ink-2 px-2 py-1 font-semibold"
            >
              <abbr title={d}>{d.slice(0, 3)}</abbr>
            </div>
          ))}
        </div>
        {Array.from({ length: Math.ceil(cells.length / 7) }, (_, row) => (
          <div key={row} role="row" className="contents">
            {cells.slice(row * 7, row * 7 + 7).map((day, i) => (
              <div
                key={day ?? `blank-${row}-${i}`}
                role="gridcell"
                aria-label={day ?? undefined}
                className={cn(
                  'border-line bg-paper min-h-24 border-t p-1',
                  i > 0 && 'border-l',
                  day === today && 'bg-crimson-soft'
                )}
              >
                {day ? (
                  <>
                    <span className="text-caption text-ink-2">{Number(day.slice(8))}</span>
                    <ul className="flex flex-col gap-0.5">
                      {(byDay.get(day) ?? []).map((b) => (
                        <li key={b.id}>
                          <NextLink
                            href={`/${area}/classes/bookings/${b.id}`}
                            className="text-caption text-ink hover:bg-parchment-2 block truncate rounded px-1"
                            title={`${b.title}, ${formatDateTime(b.startsAt)}`}
                          >
                            {formatTime(b.startsAt).replace(' EAT', '')} {b.title}
                          </NextLink>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** One booked class: join, move, cancel, feedback, and reporting problems. Booking emails link here. */
export function MyClassBooking({ id, area }: { id: string; area: ClassArea }) {
  const bookings = useMine();
  const b = bookings.data?.find((x) => x.id === id);
  const crumbs = (
    <Breadcrumbs
      items={[
        {
          label: area === 'family' ? 'Booked classes' : 'My schedule',
          href: `/${area}/classes/bookings`,
        },
        { label: b?.title ?? 'Class' },
      ]}
    />
  );

  if (bookings.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;
  if (bookings.isError)
    return <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />;
  if (!b)
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title="Class" />
        <EmptyState title="Booking not found">
          It may belong to another account, or be older than your recent bookings.
        </EmptyState>
      </>
    );

  return (
    <>
      <PageHeader
        breadcrumbs={crumbs}
        title={b.title}
        description={`${formatDateTime(b.startsAt)} to ${formatTime(b.endsAt)} · ${CLASS_KINDS[b.kind]} · With ${b.teacher.name}${area === 'family' ? ` · For ${b.learner.name}` : ''}`}
        actions={<JoinButton booking={b} />}
      />
      <div className="flex max-w-3xl flex-col gap-6">
        <StatusCard booking={b} area={area} />
        {b.sessionNotes ? (
          <Card>
            <CardHeader title="Notes from the teacher" />
            <CardBody>
              <p className="text-body text-ink whitespace-pre-line">{b.sessionNotes}</p>
            </CardBody>
          </Card>
        ) : null}
        <FeedbackCard booking={b} />
        <ProblemsCard booking={b} area={area} />
      </div>
    </>
  );
}

function JoinButton({ booking: b }: { booking: ClassBooking }) {
  const api = useApi();
  const refresh = useRefresh();
  const now = useNow();
  const [busy, setBusy] = useState(false);
  if (b.status !== 'Scheduled' || Date.parse(b.endsAt) <= now) return null;
  const opens = Date.parse(b.joinOpensAt);

  async function join() {
    setBusy(true);
    const tab = window.open('', '_blank');
    try {
      const { data } = await api.fetch.POST(`${MINE}/{id}/join`, {
        params: { path: { id: b.id } },
      });
      if (data && tab) tab.location.href = data.meetLink;
      else if (data) window.location.href = data.meetLink;
      await refresh();
    } catch (e) {
      tab?.close();
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return now < opens ? (
    <p className="text-body-s text-ink-2">You can join from {formatTime(b.joinOpensAt)}.</p>
  ) : (
    <Button loading={busy} leadingIcon={<Video aria-hidden="true" />} onClick={() => void join()}>
      Join class
    </Button>
  );
}

function StatusCard({ booking: b, area }: { booking: ClassBooking; area: ClassArea }) {
  const now = useNow();
  const { session } = useSession();
  const [acting, setActing] = useState<'cancel' | 'move' | null>(null);
  // A guardian takes part only in classes they booked themselves.
  const inClass =
    PLACED.includes(b.status) && (area === 'learn' || b.bookedBy.userId === session?.user.id);
  const status = BOOKING_STATUS[b.status];
  const ahead = Date.parse(b.startsAt) - now;
  const live = ACTIVE.includes(b.status) && ahead > 0;
  const movable =
    (b.status === 'Confirmed' || b.status === 'Scheduled') &&
    ahead >= 24 * HOUR &&
    Number(b.reschedules) < MAX_MOVES;

  return (
    <Card>
      <CardHeader
        title="Booking"
        action={<StatusPill tone={status.tone}>{status.label}</StatusPill>}
      />
      <CardBody className="flex flex-col gap-3">
        <Explanation booking={b} now={now} />
        {b.note ? (
          <p className="text-body-s text-ink-2">Your note to the teacher: {b.note}</p>
        ) : null}
        {b.attendance ? (
          <p className="text-body-s text-ink-2">Attendance: {ATTENDANCE[b.attendance]}</p>
        ) : null}
        {b.cancelReason ? <p className="text-body-s text-ink-2">Reason: {b.cancelReason}</p> : null}
        <p className="text-body-s flex flex-wrap gap-x-5 gap-y-2">
          <TextLink href={`/${area}/classes/${b.offeringId}`}>About this class</TextLink>
          {inClass ? (
            <TextLink href={questionsHref(area, b.offeringId)}>Questions and answers</TextLink>
          ) : null}
        </p>
        {live ? (
          <div className="flex flex-wrap gap-2">
            {movable ? (
              <Button variant="neutral" size="sm" onClick={() => setActing('move')}>
                Move to another time
              </Button>
            ) : null}
            <Button variant="tertiary" size="sm" onClick={() => setActing('cancel')}>
              {b.status === 'Requested' ? 'Withdraw request' : 'Cancel class'}
            </Button>
          </div>
        ) : null}
        {acting === 'cancel' ? (
          <CancelDialog booking={b} now={now} onClose={() => setActing(null)} />
        ) : null}
        {acting === 'move' ? <MoveDialog booking={b} onClose={() => setActing(null)} /> : null}
      </CardBody>
    </Card>
  );
}

function Explanation({ booking: b, now }: { booking: ClassBooking; now: number }) {
  // Group places come with the plan and use no credit.
  const credit = b.kind === 'OneToOne';
  const text = (() => {
    switch (b.status) {
      case 'Requested':
        return b.expiresAt
          ? `Waiting for ${b.teacher.name} to confirm, by ${formatDateTime(b.expiresAt)}. No credit is used until then.`
          : `Waiting for ${b.teacher.name} to confirm.`;
      case 'Confirmed':
        return `${credit ? 'Confirmed, and one session credit is used.' : 'Your place is booked.'} The teacher adds the joining link before the class; you will get an email.`;
      case 'Scheduled':
        return Date.parse(b.endsAt) > now
          ? 'Ready. Join here from 15 minutes before the class starts.'
          : 'This class has ended. The teacher marks attendance after it.';
      case 'Completed':
        return 'Attended.';
      case 'NoShow':
        return credit ? 'Marked as missed, so the credit was used.' : 'Marked as missed.';
      case 'Excused':
        return credit ? 'Excused by the teacher. The credit came back.' : 'Excused by the teacher.';
      case 'Cancelled':
        return b.teacherNoShow
          ? `The teacher missed this class.${credit ? ' The credit came back.' : ''}`
          : b.creditReturned
            ? 'Cancelled. The credit came back.'
            : b.usedCredit
              ? 'Cancelled less than 24 hours ahead, so the credit was used.'
              : 'Cancelled.';
    }
  })();
  return <p className="text-body text-ink">{text}</p>;
}

function CancelDialog({
  booking: b,
  now,
  onClose,
}: {
  booking: ClassBooking;
  now: number;
  onClose: () => void;
}) {
  const api = useApi();
  const refresh = useRefresh();
  const requested = b.status === 'Requested';
  const credit = b.kind === 'OneToOne';
  const late = !requested && now > Date.parse(b.freeCancellationUntil);

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={requested ? 'Withdraw this request?' : 'Cancel this class?'}
      description={
        requested
          ? 'The teacher is told. No credit was used.'
          : !credit
            ? 'Your place is given up and the teacher is told.'
            : late
              ? 'It starts in less than 24 hours, so the session credit stays used.'
              : 'The teacher is told and the session credit comes back.'
      }
      confirmLabel={requested ? 'Withdraw request' : 'Cancel class'}
      cancelLabel="Keep it"
      tone="destructive"
      onConfirm={async () => {
        try {
          await api.fetch.POST(`${MINE}/{id}/cancel`, {
            params: { path: { id: b.id } },
            body: { reason: null },
          });
          toast.success(requested ? 'Request withdrawn.' : 'Class cancelled.');
          await refresh();
        } catch (e) {
          toast.error(userMessage(e));
          throw e;
        }
      }}
    />
  );
}

function MoveDialog({ booking: b, onClose }: { booking: ClassBooking; onClose: () => void }) {
  const api = useApi();
  const refresh = useRefresh();
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const oneToOne = b.kind === 'OneToOne';
  const left = MAX_MOVES - Number(b.reschedules);

  async function submit() {
    if (!choice) return;
    setBusy(true);
    try {
      await api.fetch.POST(`${MINE}/{id}/reschedule`, {
        params: { path: { id: b.id } },
        body: oneToOne
          ? { startsAt: choice, sessionId: null }
          : { startsAt: null, sessionId: choice },
      });
      toast.success('Class moved. The teacher has been told.');
      await refresh();
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title="Move this class"
        description={`${oneToOne ? 'The credit stays with the class. ' : ''}You can move it ${left === 1 ? 'once more' : `${left} more times`}.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Keep the time
              </Button>
            </DialogClose>
            <Button loading={busy} disabled={!choice} onClick={() => void submit()}>
              Move class
            </Button>
          </>
        }
      >
        {oneToOne ? (
          <TimeChooser
            offeringId={b.offeringId}
            value={choice}
            onChange={setChoice}
            exclude={b.startsAt}
          />
        ) : (
          <SessionChooser
            offeringId={b.offeringId}
            value={choice}
            onChange={setChoice}
            exclude={b.sessionId}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

const RATINGS = [
  { value: '5', label: '5: Excellent' },
  { value: '4', label: '4: Good' },
  { value: '3', label: '3: Fair' },
  { value: '2', label: '2: Poor' },
  { value: '1', label: '1: Very poor' },
];

function FeedbackCard({ booking: b }: { booking: ClassBooking }) {
  const api = useApi();
  const refresh = useRefresh();
  const now = useNow();
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  if (b.feedbackAt)
    return (
      <Card>
        <CardHeader title="Your feedback" />
        <CardBody className="flex flex-col gap-1">
          <p className="text-body text-ink">Rated {Number(b.feedbackRating)} of 5.</p>
          {b.feedbackComment ? (
            <p className="text-body-s text-ink-2">“{b.feedbackComment}”</p>
          ) : null}
        </CardBody>
      </Card>
    );
  if (b.status !== 'Completed' || now > Date.parse(b.endsAt) + FEEDBACK_DAYS * 24 * HOUR)
    return null;

  async function send() {
    setBusy(true);
    try {
      await api.fetch.POST(`${MINE}/{id}/feedback`, {
        params: { path: { id: b.id } },
        body: { rating: Number(rating), comment: comment.trim() || null },
      });
      toast.success('Thank you for the feedback.');
      await refresh();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="How was the class?"
        description="Only the teacher and our staff see this. It is never published."
      />
      <CardBody className="flex flex-col gap-4">
        <RadioGroup
          aria-label="Rating"
          value={rating}
          onValueChange={setRating}
          options={RATINGS}
        />
        <Field label="Comment" optionalText="optional">
          <Textarea
            rows={3}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </Field>
        <div>
          <Button loading={busy} disabled={!rating} onClick={() => void send()}>
            Send feedback
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

function ProblemsCard({ booking: b, area }: { booking: ClassBooking; area: ClassArea }) {
  const now = useNow();
  const [raising, setRaising] = useState<'no-show' | 'concern' | null>(null);
  const started = Date.parse(b.startsAt);
  const canReport =
    !b.teacherNoShow &&
    (['Confirmed', 'Scheduled', 'Completed', 'NoShow'] as const).some((s) => s === b.status) &&
    now >= started + 15 * MINUTE &&
    now <= Date.parse(b.endsAt) + 48 * HOUR;
  if (b.status === 'Requested') return null;

  return (
    <Card>
      <CardHeader
        title="Something wrong?"
        description="Tell our staff if the teacher didn't turn up, or about anything in the class that worried you."
      />
      <CardBody className="flex flex-wrap gap-2">
        {canReport ? (
          <Button variant="neutral" size="sm" onClick={() => setRaising('no-show')}>
            The teacher didn&apos;t turn up
          </Button>
        ) : null}
        <Button variant="tertiary" size="sm" onClick={() => setRaising('concern')}>
          Raise a concern
        </Button>
        <BlockTeacherButton teacher={b.teacher} area={area} />
        {raising ? (
          <ProblemDialog booking={b} kind={raising} onClose={() => setRaising(null)} />
        ) : null}
      </CardBody>
    </Card>
  );
}

function ProblemDialog({
  booking: b,
  kind,
  onClose,
}: {
  booking: ClassBooking;
  kind: 'no-show' | 'concern';
  onClose: () => void;
}) {
  const api = useApi();
  const refresh = useRefresh();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const noShow = kind === 'no-show';

  async function send() {
    setBusy(true);
    try {
      await api.fetch.POST(noShow ? `${MINE}/{id}/report-no-show` : `${MINE}/{id}/concerns`, {
        params: { path: { id: b.id } },
        body: { description: text.trim() },
      });
      toast.success(
        noShow
          ? b.kind === 'OneToOne'
            ? 'Reported. Staff will check, and if the class was missed the credit comes back.'
            : 'Reported. Staff will check.'
          : 'Thank you. Staff will look into it.'
      );
      await refresh();
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title={noShow ? 'Report a missed class' : 'Raise a concern'}
        description={`${b.title}, ${formatDateTime(b.startsAt)}.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} disabled={!text.trim()} onClick={() => void send()}>
              Send to staff
            </Button>
          </>
        }
      >
        {noShow ? (
          <Alert tone="info" className="mb-4">
            Staff check the class record.
            {b.kind === 'OneToOne' ? ' If the teacher missed it, the credit comes back.' : ''}
          </Alert>
        ) : null}
        <Field label="What happened" required>
          <Textarea
            rows={5}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
