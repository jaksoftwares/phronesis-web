'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menu';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime, formatTime } from '@/lib/format';
import { ACTIVE, ATTENDANCE, BOOKING_STATUS, CLASS_KINDS, type ClassBooking } from './classes';
import { SessionChooser, TimeChooser } from './class-times';

const BOOKINGS = '/api/v1/teacher/bookings';

function useBookings() {
  const api = useApi();
  return api.query.useQuery('get', BOOKINGS, {});
}

function useRefresh() {
  const api = useApi();
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', BOOKINGS, {}).queryKey,
      }),
      queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', '/api/v1/teacher/sessions').queryKey,
      }),
    ]);
  };
}

/** Teacher Arena → Bookings: requests to answer, classes coming up and what has happened. */
export function TeacherBookings() {
  const bookings = useBookings();
  const now = new Date().toISOString();
  const all = bookings.data ?? [];
  const requests = all
    .filter((b) => b.status === 'Requested')
    .sort((a, b) => (a.expiresAt ?? a.startsAt).localeCompare(b.expiresAt ?? b.startsAt));
  const upcoming = all
    .filter((b) => (b.status === 'Confirmed' || b.status === 'Scheduled') && b.endsAt > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = all
    .filter((b) => !requests.includes(b) && !upcoming.includes(b))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));

  return (
    <>
      <PageHeader
        title="Bookings"
        description="Answer one-to-one requests before they lapse, and keep track of who is coming to your classes."
      />
      {bookings.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : bookings.isError ? (
        <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
      ) : (
        <Tabs defaultValue={requests.length > 0 ? 'requests' : 'upcoming'} className="max-w-4xl">
          <TabsList>
            <TabsTrigger value="requests">Requests ({requests.length})</TabsTrigger>
            <TabsTrigger value="upcoming">Coming up ({upcoming.length})</TabsTrigger>
            <TabsTrigger value="past">Past and cancelled</TabsTrigger>
          </TabsList>
          <TabsContent value="requests">
            <BookingList bookings={requests} empty="No requests waiting for you." />
          </TabsContent>
          <TabsContent value="upcoming">
            <BookingList bookings={upcoming} empty="No classes booked yet." />
          </TabsContent>
          <TabsContent value="past">
            <BookingList bookings={past} empty="Nothing here yet." />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function BookingList({ bookings, empty }: { bookings: ClassBooking[]; empty: string }) {
  if (bookings.length === 0) return <EmptyState title={empty} className="mt-4" />;
  return (
    <ul className="divide-line border-line bg-paper mt-4 flex flex-col divide-y rounded-lg border">
      {bookings.map((b) => (
        <li key={b.id} className="px-5 py-4">
          <BookingSummary booking={b} linked />
        </li>
      ))}
    </ul>
  );
}

function BookingSummary({
  booking: b,
  linked = false,
}: {
  booking: ClassBooking;
  linked?: boolean;
}) {
  const status = BOOKING_STATUS[b.status];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          {linked ? (
            <TextLink
              href={`/teach/classes/bookings/${b.id}`}
              className="text-body-l font-semibold"
            >
              {b.learner.name}: {b.title}
            </TextLink>
          ) : (
            <h2 className="text-body-l text-ink font-semibold">
              {b.learner.name}: {b.title}
            </h2>
          )}
          <p className="text-body-s text-ink-2">
            {formatDateTime(b.startsAt)} to {formatTime(b.endsAt)} · {CLASS_KINDS[b.kind]}
            {b.bookedBy.userId !== b.learner.userId ? ` · Booked by ${b.bookedBy.name}` : ''}
          </p>
          {b.status === 'Requested' && b.expiresAt ? (
            <p className="text-body-s text-warning">Answer by {formatDateTime(b.expiresAt)}</p>
          ) : null}
          {b.attendance ? (
            <p className="text-body-s text-ink-2">Attendance: {ATTENDANCE[b.attendance]}</p>
          ) : null}
          {b.cancelReason ? (
            <p className="text-body-s text-ink-2">Reason: {b.cancelReason}</p>
          ) : null}
        </div>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </div>
      {b.note ? (
        <blockquote className="border-line text-body-s text-ink-2 border-l-4 pl-3">
          {b.note}
        </blockquote>
      ) : null}
      <BookingActions booking={b} />
    </div>
  );
}

/** Teacher Arena → one booking, the page booking emails link to. */
export function TeacherBooking({ id }: { id: string }) {
  const bookings = useBookings();
  const booking = bookings.data?.find((b) => b.id === id);
  const crumbs = (
    <Breadcrumbs
      items={[{ label: 'Bookings', href: '/teach/classes/bookings' }, { label: 'Booking' }]}
    />
  );

  return (
    <>
      <PageHeader breadcrumbs={crumbs} title={booking ? booking.title : 'Booking'} />
      {bookings.isPending ? (
        <Skeleton className="h-48 w-full max-w-3xl" />
      ) : bookings.isError ? (
        <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
      ) : !booking ? (
        <EmptyState title="Booking not found">
          It may be older than your recent bookings. See all of them under Bookings.
        </EmptyState>
      ) : (
        <div className="border-line bg-paper flex max-w-3xl flex-col gap-4 rounded-lg border px-5 py-4">
          <BookingSummary booking={booking} />
          <p className="text-body-s">
            <TextLink href={`/teach/classes/sessions/${booking.sessionId}`}>
              Open the class session
            </TextLink>
          </p>
        </div>
      )}
    </>
  );
}

type Acting = 'decline' | 'cancel' | 'move' | null;

function BookingActions({ booking: b }: { booking: ClassBooking }) {
  const api = useApi();
  const refresh = useRefresh();
  const [acting, setActing] = useState<Acting>(null);
  const [busy, setBusy] = useState(false);
  const live = ACTIVE.includes(b.status) && b.startsAt > new Date().toISOString();
  if (!live) return null;

  async function confirm() {
    setBusy(true);
    try {
      await api.fetch.POST(`${BOOKINGS}/{id}/confirm`, { params: { path: { id: b.id } } });
      toast.success(`Confirmed. ${b.learner.name} has been told.`);
      await refresh();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {b.status === 'Requested' ? (
        <>
          <Button size="sm" loading={busy} onClick={() => void confirm()}>
            Confirm
          </Button>
          <Button size="sm" variant="neutral" disabled={busy} onClick={() => setActing('decline')}>
            Decline
          </Button>
        </>
      ) : (
        <Button size="sm" variant="neutral" onClick={() => setActing('cancel')}>
          Cancel class
        </Button>
      )}
      {b.status !== 'Requested' ? (
        <Button size="sm" variant="tertiary" onClick={() => setActing('move')}>
          Move
        </Button>
      ) : null}
      {acting === 'decline' || acting === 'cancel' ? (
        <ReasonDialog
          booking={b}
          action={acting}
          onClose={() => setActing(null)}
          onDone={refresh}
        />
      ) : null}
      {acting === 'move' ? (
        <MoveDialog booking={b} onClose={() => setActing(null)} onDone={refresh} />
      ) : null}
    </div>
  );
}

function ReasonDialog({
  booking: b,
  action,
  onClose,
  onDone,
}: {
  booking: ClassBooking;
  action: 'decline' | 'cancel';
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const api = useApi();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const declining = action === 'decline';
  // A credit is used when a one-to-one class is confirmed; requests and group places use none.
  const credit = b.usedCredit;

  async function submit() {
    setBusy(true);
    try {
      await api.fetch.POST(`${BOOKINGS}/{id}/${action}`, {
        params: { path: { id: b.id } },
        body: { reason: reason.trim() },
      });
      toast.success(
        `${declining ? 'Request declined.' : 'Class cancelled.'}${credit ? ' The credit went back.' : ''}`
      );
      await onDone();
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
        size="sm"
        title={declining ? 'Decline this request?' : 'Cancel this class?'}
        description={`${b.learner.name}, ${formatDateTime(b.startsAt)}. They are told by email${credit ? ' and get their credit back' : ''}.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Keep it
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              loading={busy}
              disabled={!reason.trim()}
              onClick={() => void submit()}
            >
              {declining ? 'Decline request' : 'Cancel class'}
            </Button>
          </>
        }
      >
        <Field label="Reason" required hint="The learner and their guardian see this.">
          <Textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({
  booking: b,
  onClose,
  onDone,
}: {
  booking: ClassBooking;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const api = useApi();
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const oneToOne = b.kind === 'OneToOne';

  async function submit() {
    if (!choice) return;
    setBusy(true);
    try {
      await api.fetch.POST(`${BOOKINGS}/{id}/reschedule`, {
        params: { path: { id: b.id } },
        body: oneToOne
          ? { startsAt: choice, sessionId: null }
          : { startsAt: null, sessionId: choice },
      });
      toast.success(`Moved. ${b.learner.name} has been told.`);
      await onDone();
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
        description={`${b.learner.name} is booked for ${formatDateTime(b.startsAt)}. They are told about the new time by email.`}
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
