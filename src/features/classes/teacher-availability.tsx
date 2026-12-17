'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  apiTime,
  fromNairobiInput,
  nairobiDay,
  shortTime,
  WEEK,
  windowText,
  type DayOfWeek,
  type TimeWindow,
} from './classes';

type Availability = components['schemas']['AvailabilityView'];

const AVAILABILITY = '/api/v1/teacher/availability';

/** An editable window: "HH:mm" strings, "24:00" for the end of the day. */
interface Slot {
  start: string;
  end: string;
}

const toSlot = (w: TimeWindow): Slot => {
  const end = shortTime(w.end);
  return { start: shortTime(w.start), end: end === '00:00' ? '24:00' : end };
};
const toWindow = (s: Slot): TimeWindow => ({ start: apiTime(s.start), end: apiTime(s.end) });

/** Teacher Arena → Availability: weekly hours, changed dates and time off, all in Nairobi time. */
export function TeacherAvailability() {
  const api = useApi();
  const availability = api.query.useQuery('get', AVAILABILITY);

  return (
    <>
      <PageHeader
        title="Availability"
        description="When learners can book one-to-one classes with you. All times are Nairobi time (EAT). Classes already booked stay booked when you change these."
      />
      {availability.isPending ? (
        <Skeleton className="h-96 w-full max-w-4xl" />
      ) : availability.isError ? (
        <ErrorState error={availability.error} onRetry={() => void availability.refetch()} />
      ) : (
        <div className="flex max-w-4xl flex-col gap-6">
          <WeeklyHours availability={availability.data} />
          <ChangedDates availability={availability.data} />
          <TimeOff availability={availability.data} />
        </div>
      )}
    </>
  );
}

function useSaved() {
  const api = useApi();
  const queryClient = useQueryClient();
  return (data: Availability) =>
    queryClient.setQueryData(api.query.queryOptions('get', AVAILABILITY).queryKey, data);
}

function SlotsEditor({
  slots,
  onChange,
  label,
}: {
  slots: Slot[];
  onChange: (slots: Slot[]) => void;
  label: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      {slots.map((s, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <Input
            type="time"
            step={900}
            value={s.start}
            aria-label={`${label}: time ${i + 1} starts`}
            className="w-32"
            onChange={(e) =>
              onChange(slots.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))
            }
          />
          <span className="text-ink-2" aria-hidden="true">
            to
          </span>
          <Input
            type="time"
            step={900}
            value={s.end === '24:00' ? '00:00' : s.end}
            aria-label={`${label}: time ${i + 1} ends`}
            className="w-32"
            onChange={(e) =>
              onChange(
                slots.map((x, j) =>
                  j === i ? { ...x, end: e.target.value === '00:00' ? '24:00' : e.target.value } : x
                )
              )
            }
          />
          <IconButton
            variant="tertiary"
            label={`Remove ${label} time ${i + 1}`}
            icon={<Trash2 aria-hidden="true" />}
            onClick={() => onChange(slots.filter((_, j) => j !== i))}
          />
        </div>
      ))}
      <div>
        <Button
          variant="tertiary"
          size="sm"
          leadingIcon={<Plus aria-hidden="true" />}
          onClick={() => onChange([...slots, { start: '09:00', end: '12:00' }])}
        >
          Add time{slots.length > 0 ? '' : ` on ${label}`}
        </Button>
      </div>
    </div>
  );
}

function WeeklyHours({ availability: a }: { availability: Availability }) {
  const api = useApi();
  const saved = useSaved();
  const [week, setWeek] = useState<Record<DayOfWeek, Slot[]>>(() => {
    const days = Object.fromEntries(WEEK.map((d) => [d, [] as Slot[]])) as Record<
      DayOfWeek,
      Slot[]
    >;
    for (const w of a.weekly) days[w.day].push(toSlot(w.window));
    return days;
  });
  const [notice, setNotice] = useState(String(Number(a.minNoticeHours)));
  const [horizon, setHorizon] = useState(String(Number(a.horizonDays)));
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(`${AVAILABILITY}/weekly`, {
        body: {
          weekly: WEEK.flatMap((day) => week[day].map((s) => ({ day, window: toWindow(s) }))),
          minNoticeHours: Number(notice),
          horizonDays: Number(horizon),
        },
      });
      if (data) saved(data);
      toast.success('Weekly hours saved.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Weekly hours"
        description="Times you usually teach, repeated every week. Use quarter hours, e.g. 16:00 to 18:30."
      />
      <CardBody className="flex flex-col gap-5">
        <ul className="divide-line flex flex-col divide-y">
          {WEEK.map((day) => (
            <li key={day} className="grid gap-2 py-3 sm:grid-cols-[8rem_1fr]">
              <span className="text-body text-ink font-semibold">{day}</span>
              <SlotsEditor
                label={day}
                slots={week[day]}
                onChange={(slots) => setWeek({ ...week, [day]: slots })}
              />
            </li>
          ))}
        </ul>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Notice you need"
            hint="Hours before a class that learners must book (1 to 72)."
          >
            <Input
              type="number"
              min={1}
              max={72}
              value={notice}
              onChange={(e) => setNotice(e.target.value)}
            />
          </Field>
          <Field label="How far ahead" hint="Days ahead learners can book (7 to 90).">
            <Input
              type="number"
              min={7}
              max={90}
              value={horizon}
              onChange={(e) => setHorizon(e.target.value)}
            />
          </Field>
        </div>
        <div>
          <Button loading={busy} onClick={() => void save()}>
            Save weekly hours
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

function ChangedDates({ availability: a }: { availability: Availability }) {
  const api = useApi();
  const saved = useSaved();
  const [date, setDate] = useState<Date | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [busy, setBusy] = useState(false);
  const today = nairobiDay(new Date());
  const upcoming = a.overrides.filter((o) => o.date >= today);

  async function save() {
    if (!date) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(`${AVAILABILITY}/dates/{date}`, {
        params: { path: { date: nairobiDay(date) } },
        body: { windows: slots.map(toWindow) },
      });
      if (data) saved(data);
      toast.success(`${formatDate(date)} saved.`);
      setDate(null);
      setSlots([]);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function restore(day: string) {
    try {
      const { data } = await api.fetch.DELETE(`${AVAILABILITY}/dates/{date}`, {
        params: { path: { date: day } },
      });
      if (data) saved(data);
      toast.success('That date follows your weekly hours again.');
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader
        title="Changed dates"
        description="Different hours on one date, or the whole day off. Leave the times empty for a day off."
      />
      <CardBody className="flex flex-col gap-5">
        {upcoming.length > 0 ? (
          <ul className="divide-line border-line flex flex-col divide-y rounded-md border">
            {upcoming.map((o) => (
              <li
                key={o.date}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
              >
                <span className="text-body text-ink">
                  <span className="font-semibold">{formatDate(`${o.date}T12:00:00+03:00`)}</span>
                  {': '}
                  {o.windows.length === 0 ? 'Day off' : o.windows.map(windowText).join(', ')}
                </span>
                <Button variant="tertiary" size="sm" onClick={() => void restore(o.date)}>
                  Use weekly hours
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-col gap-3">
          <Field label="Date">
            <DatePicker
              value={date}
              onValueChange={(d) => {
                setDate(d);
                const existing = d ? a.overrides.find((o) => o.date === nairobiDay(d)) : undefined;
                setSlots(existing ? existing.windows.map(toSlot) : []);
              }}
              disabled={{ before: new Date() }}
            />
          </Field>
          {date ? (
            <>
              <SlotsEditor label={formatDate(date)} slots={slots} onChange={setSlots} />
              <div>
                <Button loading={busy} onClick={() => void save()}>
                  {slots.length === 0 ? 'Take the day off' : 'Save these times'}
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}

function TimeOff({ availability: a }: { availability: Availability }) {
  const api = useApi();
  const saved = useSaved();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const now = new Date().toISOString();
  const blocks = a.blocks.filter((b) => b.endsAt > now);

  async function block() {
    const startsAt = fromNairobiInput(from);
    const endsAt = fromNairobiInput(to);
    if (!startsAt || !endsAt) {
      toast.error('Choose when the time off starts and ends.');
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${AVAILABILITY}/blocks`, {
        body: { startsAt, endsAt, reason: reason.trim() || null },
      });
      if (data) saved(data);
      toast.success('Time off added.');
      setFrom('');
      setTo('');
      setReason('');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      const { data } = await api.fetch.DELETE(`${AVAILABILITY}/blocks/{id}`, {
        params: { path: { id } },
      });
      if (data) saved(data);
      toast.success('Time off removed.');
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader
        title="Time off"
        description="Leave, travel or exams: no one can book you in this time. Up to 120 days at a time."
      />
      <CardBody className="flex flex-col gap-5">
        {blocks.length > 0 ? (
          <ul className="divide-line border-line flex flex-col divide-y rounded-md border">
            {blocks.map((b) => (
              <li
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
              >
                <span className="text-body text-ink">
                  {formatDateTime(b.startsAt)} to {formatDateTime(b.endsAt)}
                  {b.reason ? <span className="text-ink-2"> · {b.reason}</span> : null}
                </span>
                <IconButton
                  variant="tertiary"
                  label="Remove this time off"
                  icon={<Trash2 aria-hidden="true" />}
                  onClick={() => void remove(b.id)}
                />
              </li>
            ))}
          </ul>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From">
            <Input
              type="datetime-local"
              step={900}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="Until">
            <Input
              type="datetime-local"
              step={900}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Note" optionalText="optional" hint="Only you and staff see this.">
          <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div>
          <Button variant="secondary" loading={busy} onClick={() => void block()}>
            Add time off
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
