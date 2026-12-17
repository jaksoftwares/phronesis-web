'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Badge, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { usePermission } from '@/lib/session/session-provider';
import { formatDateTime, formatTime } from '@/lib/format';
import { SessionChooser, TimeChooser } from './class-times';
import {
  ACTIVE,
  ATTENDANCE,
  BOOKING_STATUS,
  CLASS_KINDS,
  durationText,
  fromNairobiInput,
  OFFERING_STATUS,
  useNow,
  WEEK,
  windowText,
  type ClassBooking,
  type ClassKind,
  type ClassOffering,
  type ClassOfferingStatus,
} from './classes';
import { questionsHref } from './class-questions';
import { ClassForm, Lifecycle, type LifecycleAction, type SaveClassBody } from './teacher-classes';

type Session = components['schemas']['ClassSessionView'];

const ADMIN = '/api/v1/admin/classes';
const ANY = 'any';

/** Staff Console → Classes: every class, by status, kind and title. */
export function StaffClasses() {
  const api = useApi();
  const [status, setStatus] = useState(ANY);
  const [kind, setKind] = useState(ANY);
  const [search, setSearch] = useState('');
  const classes = api.query.useQuery('get', ADMIN, {
    params: {
      query: {
        status: status === ANY ? undefined : (status as ClassOfferingStatus),
        kind: kind === ANY ? undefined : (kind as ClassKind),
        search: search.trim() || undefined,
      },
    },
  });

  return (
    <>
      <PageHeader
        title="Classes"
        description="One-to-one and group classes. Schedule group sessions, change Meet links, and step in on bookings."
        actions={
          <Button asChild leadingIcon={<Plus aria-hidden="true" />}>
            <NextLink href="/staff/classes/new">New class</NextLink>
          </Button>
        }
      />
      <div className="mb-6 grid max-w-5xl gap-4 sm:grid-cols-3">
        <Field label="Search">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <Field label="Status">
          <Select
            value={status}
            onValueChange={setStatus}
            options={[
              { value: ANY, label: 'Any status' },
              ...(Object.keys(OFFERING_STATUS) as ClassOfferingStatus[]).map((s) => ({
                value: s,
                label: OFFERING_STATUS[s].label,
              })),
            ]}
          />
        </Field>
        <Field label="Kind">
          <Select
            value={kind}
            onValueChange={setKind}
            options={[
              { value: ANY, label: 'Any kind' },
              { value: 'OneToOne', label: CLASS_KINDS.OneToOne },
              { value: 'Group', label: CLASS_KINDS.Group },
            ]}
          />
        </Field>
      </div>
      {classes.isPending ? (
        <Skeleton className="h-64 w-full max-w-5xl" />
      ) : classes.isError ? (
        <ErrorState error={classes.error} onRetry={() => void classes.refetch()} />
      ) : classes.data.length === 0 ? (
        <EmptyState title="No classes match">Change the filters, or create a class.</EmptyState>
      ) : (
        <ul className="divide-line border-line bg-paper flex max-w-5xl flex-col divide-y rounded-lg border">
          {classes.data.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="flex flex-col gap-1">
                <TextLink href={`/staff/classes/${c.id}`} className="text-body font-semibold">
                  {c.title}
                </TextLink>
                <p className="text-body-s text-ink-2">
                  {CLASS_KINDS[c.kind]} · Grade {Number(c.grade)} · {c.subject.name} ·{' '}
                  {durationText(Number(c.durationMinutes))}
                  {c.kind === 'Group' ? ` · ${Number(c.capacity)} seats` : ''} ·{' '}
                  {c.teacher ? c.teacher.name : 'No teacher'}
                </p>
              </div>
              <StatusPill tone={OFFERING_STATUS[c.status].tone}>
                {OFFERING_STATUS[c.status].label}
              </StatusPill>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Staff Console → one class: details, teacher, lifecycle and its sessions. */
export function StaffClassEditor({ id }: { id?: string }) {
  const api = useApi();
  const moderates = usePermission('classes.questions');
  const router = useRouter();
  const queryClient = useQueryClient();
  const offering = api.query.useQuery(
    'get',
    `${ADMIN}/{id}`,
    { params: { path: { id: id ?? '' } } },
    { enabled: Boolean(id) }
  );

  function remember(data: ClassOffering) {
    queryClient.setQueryData(
      api.query.queryOptions('get', `${ADMIN}/{id}`, { params: { path: { id: data.id } } })
        .queryKey,
      data
    );
    void queryClient.invalidateQueries({ queryKey: ['get', ADMIN] });
  }

  async function act(action: LifecycleAction) {
    const { data } = await api.fetch.POST(`${ADMIN}/{id}/${action}`, {
      params: { path: { id: id! } },
    });
    if (data) remember(data);
  }

  async function save(body: SaveClassBody) {
    const { data } = offering.data
      ? await api.fetch.PUT(`${ADMIN}/{id}`, { params: { path: { id: offering.data.id } }, body })
      : await api.fetch.POST(ADMIN, { body });
    if (!data) return;
    remember(data);
    if (!offering.data) router.push(`/staff/classes/${data.id}`);
  }

  if (id && offering.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (id && offering.isError)
    return <ErrorState error={offering.error} onRetry={() => void offering.refetch()} />;
  const o = offering.data;

  return (
    <>
      <PageHeader
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: 'Classes', href: '/staff/classes' },
              { label: o?.title ?? 'New class' },
            ]}
          />
        }
        title={o?.title ?? 'New class'}
        description={
          o
            ? `${CLASS_KINDS[o.kind]} · ${o.teacher ? o.teacher.name : 'No teacher yet'}`
            : undefined
        }
        actions={
          o ? (
            <>
              {moderates ? (
                <Button asChild variant="neutral">
                  <NextLink href={questionsHref('staff', o.id)}>Questions</NextLink>
                </Button>
              ) : null}
              <Lifecycle offering={o} onAct={act} />
            </>
          ) : null
        }
      />
      <div className="flex flex-col gap-6">
        {o ? <SessionsCard offering={o} /> : null}
        <ClassForm key={o?.updatedAt ?? 'new'} offering={o} onSave={save} staff />
      </div>
    </>
  );
}

function useSessionsKey(offeringId: string) {
  const api = useApi();
  return api.query.queryOptions('get', `${ADMIN}/{id}/sessions`, {
    params: { path: { id: offeringId } },
  }).queryKey;
}

function SessionsCard({ offering: o }: { offering: ClassOffering }) {
  const api = useApi();
  const sessions = api.query.useQuery('get', `${ADMIN}/{id}/sessions`, {
    params: { path: { id: o.id } },
  });
  const group = o.kind === 'Group';

  return (
    <Card className="max-w-4xl">
      <CardHeader
        title="Sessions"
        description={
          group
            ? 'Sessions from now on. Schedule them in the teacher’s available time (Nairobi time).'
            : 'One-to-one sessions are made when learners book; they show here from now on.'
        }
      />
      <CardBody className="flex flex-col gap-4">
        {group && o.status === 'Published' && o.teacher ? (
          <ScheduleSession offering={o} />
        ) : group ? (
          <p className="text-body-s text-ink-3">
            Publish the class with a teacher to schedule sessions.
          </p>
        ) : null}
        {sessions.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : sessions.isError ? (
          <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />
        ) : sessions.data.length === 0 ? (
          <p className="text-body-s text-ink-3">No sessions ahead.</p>
        ) : (
          <ul className="divide-line border-line flex flex-col divide-y rounded-md border">
            {sessions.data.map((s) => (
              <SessionRow key={s.id} offering={o} session={s} />
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function TeacherHours({ teacherUserId }: { teacherUserId: string }) {
  const api = useApi();
  const hours = api.query.useQuery('get', `${ADMIN}/teachers/{teacherUserId}/availability`, {
    params: { path: { teacherUserId } },
  });
  if (!hours.data) return null;
  const weekly = WEEK.map((day) => ({
    day,
    windows: hours.data.weekly.filter((w) => w.day === day).map((w) => windowText(w.window)),
  })).filter((d) => d.windows.length > 0);
  return (
    <p className="text-body-s text-ink-2">
      Teacher&apos;s weekly hours:{' '}
      {weekly.length === 0
        ? 'none set'
        : weekly.map((d) => `${d.day.slice(0, 3)} ${d.windows.join(', ')}`).join(' · ')}
    </p>
  );
}

function ScheduleSession({ offering: o }: { offering: ClassOffering }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = useSessionsKey(o.id);
  const [at, setAt] = useState('');
  const [busy, setBusy] = useState(false);

  async function schedule() {
    const startsAt = fromNairobiInput(at);
    if (!startsAt) return;
    setBusy(true);
    try {
      await api.fetch.POST(`${ADMIN}/{id}/sessions`, {
        params: { path: { id: o.id } },
        body: { startsAt },
      });
      toast.success(`Session scheduled for ${formatDateTime(startsAt)}.`);
      setAt('');
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <TeacherHours teacherUserId={o.teacher!.userId} />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="New session starts" hint="Nairobi time (EAT).">
          <Input
            type="datetime-local"
            step={900}
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
        </Field>
        <Button loading={busy} disabled={!fromNairobiInput(at)} onClick={() => void schedule()}>
          Schedule session
        </Button>
      </div>
    </div>
  );
}

type SessionAction = 'link' | 'move' | 'cancel' | null;

function SessionRow({ offering: o, session: s }: { offering: ClassOffering; session: Session }) {
  const [open, setOpen] = useState(false);
  const [acting, setActing] = useState<SessionAction>(null);
  const now = useNow();
  const live = s.status === 'Open' && Date.parse(s.startsAt) > now;
  const taken = Number(s.capacity) - Number(s.seatsLeft);

  return (
    <li className="flex flex-col gap-3 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-body text-ink font-semibold">
            {formatDateTime(s.startsAt)} to {formatTime(s.endsAt)}
          </span>
          <span className="text-body-s text-ink-2">
            {taken} of {Number(s.capacity)} booked · {s.meetLink ? 'Link added' : 'No link yet'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.status === 'Cancelled' ? <Badge tone="neutral">Cancelled</Badge> : null}
          <Button variant="tertiary" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide bookings' : 'Bookings'}
          </Button>
          {s.status === 'Open' ? (
            <Button variant="neutral" size="sm" onClick={() => setActing('link')}>
              {s.meetLink ? 'Change link' : 'Add link'}
            </Button>
          ) : null}
          {live && o.kind === 'Group' ? (
            <Button variant="neutral" size="sm" onClick={() => setActing('move')}>
              Move
            </Button>
          ) : null}
          {live ? (
            <Button variant="tertiary" size="sm" onClick={() => setActing('cancel')}>
              Cancel session
            </Button>
          ) : null}
        </div>
      </div>
      {open ? <SessionBookings offering={o} session={s} /> : null}
      {acting ? (
        <SessionDialog offering={o} session={s} action={acting} onClose={() => setActing(null)} />
      ) : null}
    </li>
  );
}

function SessionDialog({
  offering: o,
  session: s,
  action,
  onClose,
}: {
  offering: ClassOffering;
  session: Session;
  action: Exclude<SessionAction, null>;
  onClose: () => void;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = useSessionsKey(o.id);
  const [text, setText] = useState(action === 'link' ? (s.meetLink ?? '') : '');
  const [busy, setBusy] = useState(false);
  const path = { params: { path: { id: o.id, sessionId: s.id } } };
  const copy = {
    link: {
      title: 'Meet link',
      description: 'The teacher and everyone booked in are told.',
      label: 'Meet link',
      confirm: 'Save link',
      done: 'Meet link saved.',
    },
    move: {
      title: 'Move this session',
      description:
        'Everyone booked moves with it and is told. Choose a time in the teacher’s available hours.',
      label: 'New start (Nairobi time)',
      confirm: 'Move session',
      done: 'Session moved.',
    },
    cancel: {
      title: 'Cancel this session?',
      description: 'Every place ends and everyone booked is told.',
      label: 'Reason',
      confirm: 'Cancel session',
      done: 'Session cancelled.',
    },
  }[action];

  async function submit() {
    setBusy(true);
    try {
      if (action === 'link')
        await api.fetch.PUT(`${ADMIN}/{id}/sessions/{sessionId}/meet-link`, {
          ...path,
          body: { meetLink: text.trim() },
        });
      else if (action === 'move') {
        const startsAt = fromNairobiInput(text);
        if (!startsAt) throw new Error('Choose the new start time.');
        await api.fetch.POST(`${ADMIN}/{id}/sessions/{sessionId}/move`, {
          ...path,
          body: { startsAt },
        });
      } else
        await api.fetch.POST(`${ADMIN}/{id}/sessions/{sessionId}/cancel`, {
          ...path,
          body: { reason: text.trim() },
        });
      toast.success(copy.done);
      await queryClient.invalidateQueries({ queryKey: key });
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        size="sm"
        title={copy.title}
        description={`${formatDateTime(s.startsAt)}. ${copy.description}`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Close
              </Button>
            </DialogClose>
            <Button
              variant={action === 'cancel' ? 'destructive' : 'primary'}
              loading={busy}
              disabled={!text.trim()}
              onClick={() => void submit()}
            >
              {copy.confirm}
            </Button>
          </>
        }
      >
        <Field label={copy.label} required>
          {action === 'cancel' ? (
            <Textarea
              rows={3}
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          ) : (
            <Input
              type={action === 'move' ? 'datetime-local' : 'text'}
              step={action === 'move' ? 900 : undefined}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          )}
        </Field>
      </DialogContent>
    </Dialog>
  );
}

function SessionBookings({
  offering: o,
  session: s,
}: {
  offering: ClassOffering;
  session: Session;
}) {
  const api = useApi();
  const bookings = api.query.useQuery('get', `${ADMIN}/{id}/sessions/{sessionId}/bookings`, {
    params: { path: { id: o.id, sessionId: s.id } },
  });
  const [acting, setActing] = useState<{ booking: ClassBooking; action: 'cancel' | 'move' } | null>(
    null
  );
  const now = useNow();

  if (bookings.isPending) return <Skeleton className="h-16 w-full" />;
  if (bookings.isError)
    return <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />;
  if (bookings.data.length === 0) return <p className="text-body-s text-ink-3">No bookings.</p>;

  return (
    <>
      <ul className="bg-parchment-2 flex flex-col gap-2 rounded-md p-3">
        {bookings.data.map((b) => {
          const live = ACTIVE.includes(b.status) && Date.parse(b.startsAt) > now;
          return (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-body-s text-ink">
                <span className="font-semibold">{b.learner.name}</span>
                {b.bookedBy.userId !== b.learner.userId
                  ? ` (booked by ${b.bookedBy.name})`
                  : ''} · {BOOKING_STATUS[b.status].label}
                {b.attendance ? ` · ${ATTENDANCE[b.attendance]}` : ''}
                {b.feedbackRating != null ? ` · Rated ${Number(b.feedbackRating)}/5` : ''}
              </span>
              {live ? (
                <span className="flex gap-2">
                  {b.status !== 'Requested' ? (
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => setActing({ booking: b, action: 'move' })}
                    >
                      Move
                    </Button>
                  ) : null}
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => setActing({ booking: b, action: 'cancel' })}
                  >
                    Cancel booking
                  </Button>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {acting ? (
        <BookingDialog
          booking={acting.booking}
          action={acting.action}
          onClose={() => setActing(null)}
          onDone={() => bookings.refetch().then(() => undefined)}
        />
      ) : null}
    </>
  );
}

function BookingDialog({
  booking: b,
  action,
  onClose,
  onDone,
}: {
  booking: ClassBooking;
  action: 'cancel' | 'move';
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const api = useApi();
  const [reason, setReason] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cancelling = action === 'cancel';
  const oneToOne = b.kind === 'OneToOne';

  async function submit() {
    setBusy(true);
    try {
      if (cancelling)
        await api.fetch.POST('/api/v1/admin/class-bookings/{id}/cancel', {
          params: { path: { id: b.id } },
          body: { reason: reason.trim() },
        });
      else
        await api.fetch.POST('/api/v1/admin/class-bookings/{id}/reschedule', {
          params: { path: { id: b.id } },
          body: oneToOne
            ? { startsAt: choice, sessionId: null }
            : { startsAt: null, sessionId: choice },
        });
      toast.success(
        !cancelling
          ? 'Booking moved.'
          : b.usedCredit
            ? 'Booking cancelled. The credit went back.'
            : 'Booking cancelled.'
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
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        title={
          cancelling ? `Cancel ${b.learner.name}'s booking?` : `Move ${b.learner.name}'s booking`
        }
        description={`${b.title}, ${formatDateTime(b.startsAt)}. The learner's side and the teacher are told.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Close
              </Button>
            </DialogClose>
            <Button
              variant={cancelling ? 'destructive' : 'primary'}
              loading={busy}
              disabled={cancelling ? !reason.trim() : !choice}
              onClick={() => void submit()}
            >
              {cancelling ? 'Cancel booking' : 'Move booking'}
            </Button>
          </>
        }
      >
        {cancelling ? (
          <Field label="Reason" required hint="The learner's side sees this.">
            <Textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        ) : oneToOne ? (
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
