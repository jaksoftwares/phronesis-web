'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Video } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import {
  Alert,
  Badge,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import {
  ATTENDANCE,
  BOOKING_STATUS,
  byDay,
  CLASS_KINDS,
  useNow,
  type AttendanceMark,
  type TaughtSession,
  type TaughtSessionDetail,
} from './classes';
import { questionsHref } from './class-questions';

const SESSIONS = '/api/v1/teacher/sessions';
/** The session can be opened from 30 minutes before it starts. */
const OPEN_EARLY_MS = 30 * 60 * 1000;
const ATTENDANCE_DAYS = 7;

/** Teacher Arena → Sessions: classes coming up and those from the last week still to mark. */
export function TeacherSessions() {
  const api = useApi();
  const sessions = api.query.useQuery('get', SESSIONS);
  const now = new Date().toISOString();
  const upcoming = (sessions.data ?? []).filter((s) => s.endsAt > now);
  const recent = (sessions.data ?? []).filter((s) => s.endsAt <= now).reverse();

  return (
    <>
      <PageHeader
        title="Sessions"
        description="Every class you're teaching. Add the Google Meet link, open the class, then mark who came."
      />
      {sessions.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : sessions.isError ? (
        <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />
      ) : sessions.data.length === 0 ? (
        <EmptyState title="No sessions">
          Sessions appear here when a learner books one of your classes, or staff schedule a group
          class for you.
        </EmptyState>
      ) : (
        <div className="flex max-w-4xl flex-col gap-8">
          {upcoming.length > 0 ? (
            <section className="flex flex-col gap-4">
              <h2 className="text-h3 text-ink font-bold">Coming up</h2>
              {byDay(upcoming, (s) => s.startsAt).map(([day, list]) => (
                <div key={day} className="flex flex-col gap-2">
                  <h3 className="text-body-s text-ink-2 font-semibold">
                    {formatDate(list[0]!.startsAt)}
                  </h3>
                  <SessionList sessions={list} />
                </div>
              ))}
            </section>
          ) : null}
          {recent.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-h3 text-ink font-bold">Last {ATTENDANCE_DAYS} days</h2>
              <p className="text-body-s text-ink-2">
                Mark attendance within {ATTENDANCE_DAYS} days of a class.
              </p>
              <SessionList sessions={recent} />
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}

function SessionList({ sessions }: { sessions: TaughtSession[] }) {
  return (
    <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
      {sessions.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-col gap-1">
            <TextLink href={`/teach/classes/sessions/${s.id}`} className="text-body font-semibold">
              {s.title}
            </TextLink>
            <p className="text-body-s text-ink-2">
              {formatDateTime(s.startsAt)} to {formatTime(s.endsAt)} · {CLASS_KINDS[s.kind]} ·{' '}
              {Number(s.seatsTaken)} of {Number(s.capacity)} booked
            </p>
          </div>
          {s.meetLink ? (
            <Badge tone="success">Link added</Badge>
          ) : (
            <Badge tone="warning">Link needed</Badge>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Teacher Arena → one session: link, joining, roster, attendance, notes and concerns. */
export function TeacherSession({ id }: { id: string }) {
  const api = useApi();
  const detail = api.query.useQuery('get', `${SESSIONS}/{id}`, { params: { path: { id } } });
  const crumbs = (
    <Breadcrumbs
      items={[{ label: 'Sessions', href: '/teach/classes/sessions' }, { label: 'Session' }]}
    />
  );

  if (detail.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (detail.isError)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const d = detail.data;
  const s = d.session;

  return (
    <>
      <PageHeader
        breadcrumbs={crumbs}
        title={s.title}
        description={`${formatDateTime(s.startsAt)} to ${formatTime(s.endsAt)} · ${CLASS_KINDS[s.kind]} · ${Number(s.seatsTaken)} of ${Number(s.capacity)} booked`}
        actions={
          <>
            <Button asChild variant="neutral">
              <NextLink href={questionsHref('teach', s.offeringId)}>Questions</NextLink>
            </Button>
            <JoinButton session={s} />
          </>
        }
      />
      <div className="flex max-w-4xl flex-col gap-6">
        <MeetLinkCard session={s} />
        <RosterCard detail={d} />
        <NotesCard detail={d} />
        <ConcernCard session={s} />
      </div>
    </>
  );
}

function useSessionKey(id: string) {
  const api = useApi();
  return api.query.queryOptions('get', `${SESSIONS}/{id}`, { params: { path: { id } } }).queryKey;
}

function JoinButton({ session: s }: { session: TaughtSession }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = useSessionKey(s.id);
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const opens = Date.parse(s.startsAt) - OPEN_EARLY_MS;
  const over = Date.parse(s.endsAt) <= now;
  if (over || !s.meetLink) return null;

  async function join() {
    setBusy(true);
    // Open the tab now, while the click still counts as the person's, then point it at the link.
    const tab = window.open('', '_blank');
    try {
      const { data } = await api.fetch.POST(`${SESSIONS}/{id}/join`, {
        params: { path: { id: s.id } },
      });
      if (data && tab) tab.location.href = data.meetLink;
      else if (data) window.location.href = data.meetLink;
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      tab?.close();
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return now < opens ? (
    <p className="text-body-s text-ink-2">
      You can open the class from {formatTime(new Date(opens))}.
    </p>
  ) : (
    <Button loading={busy} leadingIcon={<Video aria-hidden="true" />} onClick={() => void join()}>
      Start class
    </Button>
  );
}

function MeetLinkCard({ session: s }: { session: TaughtSession }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = useSessionKey(s.id);
  const [link, setLink] = useState(s.meetLink ?? '');
  const [editing, setEditing] = useState(!s.meetLink);
  const [busy, setBusy] = useState(false);
  const over = Date.parse(s.endsAt) <= useNow();

  async function save() {
    setBusy(true);
    try {
      await api.fetch.PUT(`${SESSIONS}/{id}/meet-link`, {
        params: { path: { id: s.id } },
        body: { meetLink: link.trim() },
      });
      toast.success('Meet link saved. Everyone booked in has been sent it.');
      setEditing(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({
          queryKey: api.query.queryOptions('get', SESSIONS).queryKey,
        }),
      ]);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Google Meet link"
        description="Create a meeting in Google Meet for this time and paste its link. Learners can join from 15 minutes before."
      />
      <CardBody className="flex flex-col gap-3">
        {s.meetLink && !editing ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a
              href={s.meetLink}
              target="_blank"
              rel="noreferrer"
              className="text-body text-crimson inline-flex items-center gap-1 font-semibold underline"
            >
              {s.meetLink}
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
            {!over ? (
              <Button variant="tertiary" size="sm" onClick={() => setEditing(true)}>
                Change link
              </Button>
            ) : null}
          </div>
        ) : over ? (
          <p className="text-body-s text-ink-3">No link was added for this session.</p>
        ) : (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Field
              label="Meet link"
              className="min-w-72 flex-1"
              hint="e.g. https://meet.google.com/abc-defg-hij"
            >
              <Input value={link} inputMode="url" onChange={(e) => setLink(e.target.value)} />
            </Field>
            <Button type="submit" loading={busy} disabled={!link.trim()}>
              Save link
            </Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

function RosterCard({ detail: d }: { detail: TaughtSessionDetail }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = useSessionKey(d.session.id);
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({});
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const started = Date.parse(d.session.startsAt) <= now;
  const closed = Date.parse(d.session.endsAt) + ATTENDANCE_DAYS * 86_400_000 < now;
  const toMark = d.bookings.filter((b) => b.status === 'Confirmed' || b.status === 'Scheduled');
  const joined = new Map(d.joins.map((j) => [j.person.userId, j.joinedAt]));
  const chosen = Object.entries(marks).filter(([id]) => toMark.some((b) => b.id === id));

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${SESSIONS}/{id}/attendance`, {
        params: { path: { id: d.session.id } },
        body: { marks: chosen.map(([bookingId, attendance]) => ({ bookingId, attendance })) },
      });
      if (data) queryClient.setQueryData(key, data);
      setMarks({});
      toast.success('Attendance saved.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Who's booked"
        description={`Mark everyone once the class has started.${d.session.kind === 'OneToOne' ? " Absent uses the learner's credit; excused gives it back." : ''}`}
      />
      <CardBody className="flex flex-col gap-4">
        {d.bookings.length === 0 ? (
          <p className="text-body-s text-ink-3">No one is booked in.</p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {d.bookings.map((b) => {
              const open = toMark.includes(b) && started && !closed;
              const status = BOOKING_STATUS[b.status];
              const at = joined.get(b.learner.userId);
              return (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex flex-col gap-0.5">
                    <TextLink
                      href={`/teach/classes/bookings/${b.id}`}
                      className="text-body font-semibold"
                    >
                      {b.learner.name}
                    </TextLink>
                    <p className="text-body-s text-ink-2">
                      {at ? `Joined ${formatTime(at)}` : 'Not joined'}
                      {b.feedbackRating != null ? ` · Rated ${Number(b.feedbackRating)} of 5` : ''}
                    </p>
                    {b.feedbackComment ? (
                      <p className="text-body-s text-ink-2">“{b.feedbackComment}”</p>
                    ) : null}
                  </div>
                  {open ? (
                    <Select
                      aria-label={`Attendance for ${b.learner.name}`}
                      className="w-40"
                      placeholder="Mark"
                      value={marks[b.id]}
                      onValueChange={(v) => setMarks({ ...marks, [b.id]: v as AttendanceMark })}
                      options={(Object.keys(ATTENDANCE) as AttendanceMark[]).map((a) => ({
                        value: a,
                        label: ATTENDANCE[a],
                      }))}
                    />
                  ) : b.attendance ? (
                    <StatusPill tone={status.tone}>{ATTENDANCE[b.attendance]}</StatusPill>
                  ) : (
                    <StatusPill tone={status.tone}>{status.label}</StatusPill>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!started && toMark.length > 0 ? (
          <p className="text-body-s text-ink-3">You can mark attendance once the class starts.</p>
        ) : null}
        {started && closed && toMark.length > 0 ? (
          <Alert tone="warning">
            Attendance closed 7 days after the class. Ask support to mark it.
          </Alert>
        ) : null}
        {chosen.length > 0 ? (
          <div>
            <Button loading={busy} onClick={() => void save()}>
              Save attendance ({chosen.length})
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function NotesCard({ detail: d }: { detail: TaughtSessionDetail }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = useSessionKey(d.session.id);
  const [notes, setNotes] = useState(d.notes ?? '');
  const [busy, setBusy] = useState(false);
  const started = Date.parse(d.session.startsAt) <= useNow();

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(`${SESSIONS}/{id}/notes`, {
        params: { path: { id: d.session.id } },
        body: { notes: notes.trim() || null },
      });
      if (data) queryClient.setQueryData(key, data);
      toast.success('Notes saved. Learners booked in can read them.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Class notes"
        description="What you covered and what to practise. Learners and their guardians see these."
      />
      <CardBody className="flex flex-col gap-3">
        {started ? (
          <>
            <Field label="Notes" optionalText="optional">
              <Textarea
                rows={5}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Field>
            <div>
              <Button variant="secondary" loading={busy} onClick={() => void save()}>
                Save notes
              </Button>
            </div>
          </>
        ) : (
          <p className="text-body-s text-ink-3">You can write notes once the class starts.</p>
        )}
      </CardBody>
    </Card>
  );
}

function ConcernCard({ session: s }: { session: TaughtSession }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function raise() {
    setBusy(true);
    try {
      await api.fetch.POST(`${SESSIONS}/{id}/concerns`, {
        params: { path: { id: s.id } },
        body: { description: text.trim() },
      });
      toast.success('Thank you. Staff will look into it.');
      setText('');
      setOpen(false);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Something wrong?"
        description="Tell staff about behaviour, safety or anything else that worried you in this class."
        action={
          <Button variant="neutral" size="sm" onClick={() => setOpen(true)}>
            Raise a concern
          </Button>
        }
      />
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent
          title="Raise a concern"
          description={`${s.title}, ${formatDateTime(s.startsAt)}. Only staff who handle safeguarding see this.`}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="neutral" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button loading={busy} disabled={!text.trim()} onClick={() => void raise()}>
                Send to staff
              </Button>
            </>
          }
        >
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
    </Card>
  );
}
