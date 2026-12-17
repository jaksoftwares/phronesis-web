'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Alert,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { fromNairobiInput, toNairobiInput } from '@/features/classes/classes';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';

type Announcement = components['schemas']['AnnouncementView'];
type Group = components['schemas']['AnnouncementGroup'];
type Status = components['schemas']['AnnouncementStatus'];

const ADMIN = '/api/v1/admin/announcements';
const ANY = 'any';
const GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

const GROUPS: Record<Group, string> = {
  Learners: 'Learners',
  Guardians: 'Parents and guardians',
  Teachers: 'Teachers',
  Staff: 'Staff',
};

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  Draft: { label: 'Draft', tone: 'neutral' },
  Scheduled: { label: 'Scheduled', tone: 'info' },
  Published: { label: 'Published', tone: 'success' },
  Withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

/** "Learners, Teachers · Grades 7, 8" */
function audienceText(a: Announcement): string {
  const who = a.groups.map((g) => GROUPS[g]).join(', ');
  if (a.classTitle) return `${who} · ${a.classTitle}`;
  return a.grades.length > 0 ? `${who} · Grade ${a.grades.map(Number).join(', ')}` : who;
}

/** When it goes or went out, in words. */
function timingText(a: Announcement): string {
  if (a.status === 'Scheduled' && a.publishAt) return `Goes out ${formatDateTime(a.publishAt)}`;
  if (a.publishedAt)
    return `Published ${formatDateTime(a.publishedAt)} · Read by ${Number(a.read)} of ${Number(a.recipients)}`;
  return `Last changed ${formatDateTime(a.updatedAt)}`;
}

/** Staff Console → Announcements: every announcement, by status, with how many have read it. */
export function StaffAnnouncements() {
  const api = useApi();
  const [status, setStatus] = useState(ANY);
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', ADMIN, {
    params: { query: { status: status === ANY ? undefined : (status as Status), page } },
  });
  const pagination = list.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Announcements"
        description="Tell learners, parents, teachers or staff something at once, now or at a time you choose."
        actions={
          <Button asChild leadingIcon={<Plus aria-hidden="true" />}>
            <NextLink href="/staff/announcements/new">New announcement</NextLink>
          </Button>
        }
      />
      <div className="mb-6 max-w-xs">
        <Field label="Status">
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: ANY, label: 'Any status' },
              ...(Object.keys(STATUS) as Status[]).map((s) => ({
                value: s,
                label: STATUS[s].label,
              })),
            ]}
          />
        </Field>
      </div>
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title={status === ANY ? 'No announcements yet' : 'None with this status'} />
      ) : (
        <div className="flex max-w-4xl flex-col gap-4">
          <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
            {list.data.data.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div className="flex flex-col gap-1">
                  <TextLink
                    href={`/staff/announcements/${a.id}`}
                    className="text-body font-semibold"
                  >
                    {a.title}
                  </TextLink>
                  <p className="text-body-s text-ink-2">{audienceText(a)}</p>
                  <p className="text-caption text-ink-3">{timingText(a)}</p>
                </div>
                <StatusPill tone={STATUS[a.status].tone}>{STATUS[a.status].label}</StatusPill>
              </li>
            ))}
          </ul>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="announcements"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

function Header({ title, description }: { title: string; description?: string }) {
  return (
    <PageHeader
      title={title}
      description={description}
      breadcrumbs={
        <Breadcrumbs
          items={[{ label: 'Announcements', href: '/staff/announcements' }, { label: title }]}
        />
      }
    />
  );
}

export function NewAnnouncement() {
  return (
    <>
      <Header title="New announcement" />
      <AnnouncementForm />
    </>
  );
}

/** Staff Console → one announcement: drafts and scheduled ones can be changed; published ones show who read them. */
export function StaffAnnouncement({ id }: { id: string }) {
  const api = useApi();
  const detail = api.query.useQuery('get', `${ADMIN}/{id}`, { params: { path: { id } } });
  if (detail.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;
  if (detail.isError)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const a = detail.data;
  const editable = a.status === 'Draft' || a.status === 'Scheduled';

  return (
    <>
      <Header title={a.title} description={timingText(a)} />
      <div className="flex max-w-3xl flex-col gap-6">
        <div>
          <StatusPill tone={STATUS[a.status].tone}>{STATUS[a.status].label}</StatusPill>
        </div>
        {a.status === 'Scheduled' && a.publishAt ? (
          <Alert tone="info" title={`Goes out ${formatDateTime(a.publishAt)}`}>
            You can still change it. Cancel the schedule to keep it as a draft.
          </Alert>
        ) : null}
        {editable ? (
          // A saved copy starts the form again from what the server holds.
          <AnnouncementForm key={a.updatedAt} announcement={a} />
        ) : (
          <Card>
            <CardHeader title="Announcement" description={audienceText(a)} />
            <CardBody className="flex flex-col gap-3">
              <p className="text-body text-ink break-words whitespace-pre-line">{a.body}</p>
              {a.showUntil ? (
                <p className="text-body-s text-ink-2">Listed until {formatDateTime(a.showUntil)}</p>
              ) : null}
              {a.withdrawnAt ? (
                <p className="text-body-s text-ink-2">Withdrawn {formatDateTime(a.withdrawnAt)}</p>
              ) : null}
            </CardBody>
          </Card>
        )}
        {a.status === 'Scheduled' || a.status === 'Published' ? (
          <Withdraw announcement={a} />
        ) : null}
      </div>
    </>
  );
}

function useSaved() {
  const api = useApi();
  const queryClient = useQueryClient();
  return async (a: Announcement) => {
    queryClient.setQueryData(
      api.query.queryOptions('get', `${ADMIN}/{id}`, { params: { path: { id: a.id } } }).queryKey,
      a
    );
    await queryClient.invalidateQueries({ queryKey: ['get', ADMIN] });
  };
}

function Withdraw({ announcement: a }: { announcement: Announcement }) {
  const api = useApi();
  const saved = useSaved();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const scheduled = a.status === 'Scheduled';

  async function withdraw() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${ADMIN}/{id}/withdraw`, {
        params: { path: { id: a.id } },
      });
      setOpen(false);
      toast.success(scheduled ? 'Schedule cancelled. It is a draft again.' : 'Withdrawn.');
      await saved(data!);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div>
        <Button variant="neutral" onClick={() => setOpen(true)}>
          {scheduled ? 'Cancel the schedule' : 'Withdraw'}
        </Button>
      </div>
      <DialogContent
        title={scheduled ? 'Cancel the schedule?' : 'Withdraw this announcement?'}
        description={
          scheduled
            ? 'It goes back to a draft and is not sent.'
            : 'People no longer see it in Phronesis. Emails already sent cannot be taken back.'
        }
        footer={
          <>
            <Button variant="neutral" disabled={busy} onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button
              variant={scheduled ? 'primary' : 'destructive'}
              loading={busy}
              onClick={() => void withdraw()}
            >
              {scheduled ? 'Cancel the schedule' : 'Withdraw'}
            </Button>
          </>
        }
      />
    </Dialog>
  );
}

type Narrow = 'everyone' | 'grades' | 'class';

function AnnouncementForm({ announcement: a }: { announcement?: Announcement }) {
  const api = useApi();
  const router = useRouter();
  const saved = useSaved();
  const { session } = useSession();
  const features = useEnabledFeatures();
  const canPickClass = features.has('classes') && can(session, 'classes.manage');

  const [title, setTitle] = useState(a?.title ?? '');
  const [body, setBody] = useState(a?.body ?? '');
  const [groups, setGroups] = useState<readonly Group[]>(a?.groups ?? []);
  const [narrow, setNarrow] = useState<Narrow>(
    a?.classId ? 'class' : a && a.grades.length > 0 ? 'grades' : 'everyone'
  );
  const [grades, setGrades] = useState<readonly number[]>(a?.grades.map(Number) ?? []);
  const [classId, setClassId] = useState(a?.classId ?? '');
  const [showUntil, setShowUntil] = useState(toNairobiInput(a?.showUntil));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const classes = api.query.useQuery(
    'get',
    '/api/v1/admin/classes',
    { params: { query: { status: 'Published' } } },
    { enabled: canPickClass && narrow === 'class' }
  );
  const classOptions = (classes.data ?? []).map((c) => ({ value: c.id, label: c.title }));
  // The chosen class may since have been unpublished; keep it shown.
  if (a?.classId && !classOptions.some((c) => c.value === a.classId))
    classOptions.unshift({ value: a.classId, label: a.classTitle ?? 'The class chosen before' });

  const forStaff = groups.includes('Staff');
  const audience = {
    groups: [...groups],
    grades: narrow === 'grades' ? [...grades] : [],
    classId: narrow === 'class' && classId ? classId : null,
  };
  const incomplete =
    !title.trim() ||
    !body.trim() ||
    groups.length === 0 ||
    (narrow === 'grades' && grades.length === 0) ||
    (narrow === 'class' && !classId);

  /** Saves and returns it; null when the API refused it (the form shows why). */
  async function save(): Promise<Announcement | null> {
    setErrors({});
    const request = {
      title: title.trim(),
      body: body.trim(),
      ...audience,
      showUntil: fromNairobiInput(showUntil),
    };
    try {
      const { data } = a
        ? await api.fetch.PUT(`${ADMIN}/{id}`, { params: { path: { id: a.id } }, body: request })
        : await api.fetch.POST(ADMIN, { body: request });
      return data!;
    } catch (e) {
      if (isApiError(e)) setErrors(e.fieldErrors);
      toast.error(userMessage(e));
      return null;
    }
  }

  async function saveOnly() {
    setBusy(true);
    const result = await save();
    setBusy(false);
    if (!result) return;
    toast.success('Saved.');
    await saved(result);
    if (!a) router.replace(`/staff/announcements/${result.id}`);
  }

  async function publish(publishAt: string | null) {
    setBusy(true);
    const draft = await save();
    if (!draft) {
      setBusy(false);
      setPublishing(false);
      return;
    }
    let result = draft;
    try {
      const { data } = await api.fetch.POST(`${ADMIN}/{id}/publish`, {
        params: { path: { id: draft.id } },
        body: { publishAt },
      });
      result = data!;
      toast.success(
        result.status === 'Scheduled' && result.publishAt
          ? `Scheduled for ${formatDateTime(result.publishAt)}.`
          : 'Published. People are being told now.'
      );
    } catch (e) {
      // The words are saved; only publishing was refused.
      toast.error(userMessage(e));
    }
    setBusy(false);
    setPublishing(false);
    await saved(result);
    if (!a) router.replace(`/staff/announcements/${result.id}`);
  }

  function toggle(group: Group, on: boolean) {
    setGroups((g) => (on ? [...g, group] : g.filter((x) => x !== group)));
    // Grades and classes don't apply to staff.
    if (group === 'Staff' && on) setNarrow('everyone');
  }

  return (
    <Card className="max-w-3xl">
      <CardBody className="flex flex-col gap-5">
        <Field label="Title" required error={errors.title?.[0]}>
          <Input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field
          label="Message"
          hint="Plain text. Line breaks are kept."
          required
          error={errors.body?.[0]}
        >
          <Textarea
            rows={8}
            value={body}
            maxLength={5000}
            onChange={(e) => setBody(e.target.value)}
          />
        </Field>
        <fieldset>
          <legend className="text-body-s text-ink font-semibold">Who it is for</legend>
          <div className="grid sm:grid-cols-2">
            {(Object.keys(GROUPS) as Group[]).map((g) => (
              <Checkbox
                key={g}
                label={GROUPS[g]}
                checked={groups.includes(g)}
                onCheckedChange={(on) => toggle(g, on === true)}
              />
            ))}
          </div>
          {errors.groups ? (
            <p role="alert" className="text-body-s text-danger">
              {errors.groups[0]}
            </p>
          ) : null}
        </fieldset>
        <Field
          label="Narrow it to"
          hint={forStaff ? 'Grades and classes don’t apply when staff are included.' : undefined}
        >
          <Select
            value={narrow}
            disabled={forStaff}
            onValueChange={(v) => setNarrow(v as Narrow)}
            options={[
              { value: 'everyone', label: 'Everyone in those groups' },
              { value: 'grades', label: 'Certain grades' },
              ...(canPickClass || a?.classId ? [{ value: 'class', label: 'One class' }] : []),
            ]}
          />
        </Field>
        {narrow === 'grades' ? (
          <fieldset>
            <legend className="text-body-s text-ink font-semibold">Grades</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4">
              {GRADES.map((g) => (
                <Checkbox
                  key={g}
                  label={`Grade ${g}`}
                  checked={grades.includes(g)}
                  onCheckedChange={(on) =>
                    setGrades((c) => (on === true ? [...c, g] : c.filter((x) => x !== g)))
                  }
                />
              ))}
            </div>
            {errors.grades ? (
              <p role="alert" className="text-body-s text-danger">
                {errors.grades[0]}
              </p>
            ) : null}
          </fieldset>
        ) : null}
        {narrow === 'class' ? (
          <Field label="Class" required error={errors.classId?.[0]}>
            <Select
              value={classId}
              onValueChange={setClassId}
              options={classOptions}
              placeholder={classes.isLoading ? 'Loading classes…' : 'Choose a class'}
            />
          </Field>
        ) : null}
        <Field
          label="Stop listing it on"
          optionalText="optional"
          hint="Nairobi time (EAT). Leave empty to keep it listed."
          error={errors.showUntil?.[0]}
        >
          <Input
            type="datetime-local"
            value={showUntil}
            onChange={(e) => setShowUntil(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy || incomplete} onClick={() => setPublishing(true)}>
            {a?.status === 'Scheduled' ? 'Publish or reschedule' : 'Publish'}
          </Button>
          <Button variant="secondary" disabled={busy || incomplete} onClick={() => void saveOnly()}>
            {a?.status === 'Scheduled' ? 'Save changes' : 'Save draft'}
          </Button>
        </div>
      </CardBody>
      <Dialog open={publishing} onOpenChange={setPublishing}>
        {publishing ? (
          <PublishDialog
            audience={audience}
            busy={busy}
            publishAt={a?.publishAt ?? null}
            onCancel={() => setPublishing(false)}
            onPublish={(at) => void publish(at)}
          />
        ) : null}
      </Dialog>
    </Card>
  );
}

/** Confirms how many people it reaches, and whether it goes now or later. */
function PublishDialog({
  audience,
  busy,
  publishAt,
  onCancel,
  onPublish,
}: {
  audience: components['schemas']['AnnouncementAudienceRequest'];
  busy: boolean;
  publishAt: string | null;
  onCancel: () => void;
  onPublish: (publishAt: string | null) => void;
}) {
  const api = useApi();
  const [when, setWhen] = useState(publishAt ? 'later' : 'now');
  const [at, setAt] = useState(toNairobiInput(publishAt));
  const size = useQuery({
    queryKey: ['announcement-audience', audience],
    queryFn: async () => (await api.fetch.POST(`${ADMIN}/audience`, { body: audience })).data!,
  });
  const count = Number(size.data?.count ?? 0);
  const later = fromNairobiInput(at);
  const needsTime = when === 'later' && !later;

  return (
    <DialogContent
      title="Publish this announcement"
      footer={
        <>
          <Button variant="neutral" disabled={busy} onClick={onCancel}>
            Not yet
          </Button>
          <Button
            loading={busy}
            disabled={needsTime}
            onClick={() => onPublish(when === 'later' ? later : null)}
          >
            {when === 'later' ? 'Schedule' : 'Publish now'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {size.isError ? (
          <Alert tone="warning">{userMessage(size.error)}</Alert>
        ) : (
          <p className="text-body text-ink" role="status">
            {size.isPending
              ? 'Counting who it reaches…'
              : count === 1
                ? 'It reaches 1 person today.'
                : `It reaches ${count.toLocaleString('en-KE')} people today.`}
          </p>
        )}
        <Field label="When">
          <Select
            value={when}
            onValueChange={setWhen}
            options={[
              { value: 'now', label: 'Now' },
              { value: 'later', label: 'At a time I choose' },
            ]}
          />
        </Field>
        {when === 'later' ? (
          <Field label="Publish at" hint="Nairobi time (EAT), up to 90 days ahead." required>
            <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </Field>
        ) : null}
      </div>
    </DialogContent>
  );
}
