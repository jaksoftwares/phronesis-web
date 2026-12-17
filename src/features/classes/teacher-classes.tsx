'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { RESOURCE_TYPES } from '@/features/content/content';
import { useReferenceData } from '@/features/people/reference';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import {
  CLASS_KINDS,
  durationText,
  OFFERING_STATUS,
  type ClassKind,
  type ClassOffering,
} from './classes';
import { questionsHref } from './class-questions';

type Material = components['schemas']['ClassMaterial'];

const MINE = '/api/v1/teacher/classes';
const DURATIONS = [30, 45, 60, 75, 90, 120, 150, 180];
const MAX_TOPICS = 5;
const MAX_MATERIALS = 20;

/** Teacher Arena → Classes: the one-to-one classes this teacher offers. */
export function TeacherClasses() {
  const api = useApi();
  const classes = api.query.useQuery('get', MINE, {});

  return (
    <>
      <PageHeader
        title="My classes"
        description="One-to-one classes learners can book in the times you're available. Publish a class to open it for booking."
        actions={
          <>
            <Button variant="neutral" asChild>
              <NextLink href="/teach/classes/availability">Availability</NextLink>
            </Button>
            <Button asChild leadingIcon={<Plus aria-hidden="true" />}>
              <NextLink href="/teach/classes/new">New class</NextLink>
            </Button>
          </>
        }
      />
      {classes.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : classes.isError ? (
        <ErrorState error={classes.error} onRetry={() => void classes.refetch()} />
      ) : classes.data.length === 0 ? (
        <EmptyState
          title="No classes yet"
          action={
            <Button asChild>
              <NextLink href="/teach/classes/new">Create a class</NextLink>
            </Button>
          }
        >
          Describe a class you teach, set your availability, then publish it for learners to book.
        </EmptyState>
      ) : (
        <ul className="divide-line border-line bg-paper flex max-w-4xl flex-col divide-y rounded-lg border">
          {classes.data.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex flex-col gap-1">
                <TextLink href={`/teach/classes/${c.id}`} className="text-body-l font-semibold">
                  {c.title}
                </TextLink>
                <p className="text-body-s text-ink-2">
                  Grade {Number(c.grade)} · {c.subject.name} ·{' '}
                  {durationText(Number(c.durationMinutes))}
                  {c.publishedAt ? ` · Published ${formatDate(c.publishedAt)}` : ''}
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

/** Create or edit one class, then publish, take down or archive it. */
export function TeacherClassEditor({ id }: { id?: string }) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const offering = api.query.useQuery(
    'get',
    `${MINE}/{id}`,
    { params: { path: { id: id ?? '' } } },
    { enabled: Boolean(id) }
  );

  const crumbs = (
    <Breadcrumbs
      items={[
        { label: 'My classes', href: '/teach/classes' },
        { label: id ? (offering.data?.title ?? 'Class') : 'New class' },
      ]}
    />
  );

  if (id && offering.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;
  if (id && offering.isError)
    return <ErrorState error={offering.error} onRetry={() => void offering.refetch()} />;

  return (
    <>
      <PageHeader
        breadcrumbs={crumbs}
        title={offering.data?.title ?? 'New class'}
        description={
          offering.data
            ? undefined
            : 'Learners see the title, description and sub-strands when they choose a class.'
        }
        actions={
          offering.data ? (
            <>
              <Button asChild variant="neutral">
                <NextLink href={questionsHref('teach', offering.data.id)}>Questions</NextLink>
              </Button>
              <Lifecycle offering={offering.data} onAct={act} />
            </>
          ) : null
        }
      />
      <ClassForm key={offering.data?.updatedAt ?? 'new'} offering={offering.data} onSave={save} />
    </>
  );

  async function act(action: LifecycleAction) {
    const { data } = await api.fetch.POST(`${MINE}/{id}/${action}`, {
      params: { path: { id: id! } },
    });
    if (data) remember(data);
  }

  async function save(body: SaveClassBody) {
    const { kind: _kind, capacity: _capacity, teacherUserId: _teacher, ...mine } = body;
    const { data } = offering.data
      ? await api.fetch.PUT(`${MINE}/{id}`, {
          params: { path: { id: offering.data.id } },
          body: mine,
        })
      : await api.fetch.POST(MINE, { body: mine });
    if (!data) return;
    remember(data);
    if (!offering.data) router.push(`/teach/classes/${data.id}`);
  }

  function remember(data: ClassOffering) {
    queryClient.setQueryData(
      api.query.queryOptions('get', `${MINE}/{id}`, { params: { path: { id: data.id } } }).queryKey,
      data
    );
    void queryClient.invalidateQueries({
      queryKey: api.query.queryOptions('get', MINE, {}).queryKey,
    });
  }
}

export type LifecycleAction = 'publish' | 'unpublish' | 'archive';

/** Publish, take down or archive a class; shared by the Teacher Arena and the Staff Console. */
export function Lifecycle({
  offering: o,
  onAct,
}: {
  offering: ClassOffering;
  onAct: (action: LifecycleAction) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [archiving, setArchiving] = useState(false);

  async function act(action: LifecycleAction, done: string) {
    setBusy(true);
    try {
      await onAct(action);
      toast.success(done);
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <StatusPill tone={OFFERING_STATUS[o.status].tone}>
        {OFFERING_STATUS[o.status].label}
      </StatusPill>
      {o.status === 'Draft' ? (
        <Button
          loading={busy}
          onClick={() =>
            void act('publish', 'Published: learners can book it now.').catch(() => {})
          }
        >
          Publish
        </Button>
      ) : null}
      {o.status === 'Published' ? (
        <Button
          variant="neutral"
          loading={busy}
          onClick={() =>
            void act('unpublish', 'Taken down. Classes already booked still go ahead.').catch(
              () => {}
            )
          }
        >
          Take down
        </Button>
      ) : null}
      {o.status !== 'Archived' ? (
        <>
          <Button variant="tertiary" disabled={busy} onClick={() => setArchiving(true)}>
            Archive
          </Button>
          <ConfirmDialog
            open={archiving}
            onOpenChange={setArchiving}
            title="Archive this class?"
            description="It can't be booked or edited again. Classes already booked still go ahead."
            confirmLabel="Archive class"
            tone="destructive"
            onConfirm={() => act('archive', 'Class archived.')}
          />
        </>
      ) : null}
    </div>
  );
}

/** Everything a class is saved with; teachers' own classes leave out kind, capacity and teacher. */
export interface SaveClassBody {
  kind: ClassKind;
  title: string;
  description: string | null;
  grade: number;
  subjectCode: string;
  topicIds: string[];
  capacity: number;
  durationMinutes: number;
  materialIds: string[];
  teacherUserId: string | null;
}

/**
 * A class's details, sub-strands and materials. Staff also choose the kind (when creating), group size and teacher.
 * onSave throws to report a failure.
 */
export function ClassForm({
  offering: o,
  onSave,
  staff = false,
}: {
  offering: ClassOffering | undefined;
  onSave: (body: SaveClassBody) => Promise<void>;
  staff?: boolean;
}) {
  const api = useApi();
  const reference = useReferenceData();
  const [kind, setKind] = useState<ClassKind>(o?.kind ?? 'OneToOne');
  const [capacity, setCapacity] = useState(String(Number(o?.capacity ?? 20)));
  const [teacher, setTeacher] = useState(o?.teacher?.userId ?? '');

  const editable = !o || o.status !== 'Archived';
  const [title, setTitle] = useState(o?.title ?? '');
  const [description, setDescription] = useState(o?.description ?? '');
  const [grade, setGrade] = useState(o ? String(Number(o.grade)) : '');
  const [subject, setSubject] = useState(o?.subject.code ?? '');
  const [topics, setTopics] = useState<string[]>(o?.topics.map((t) => t.id) ?? []);
  const [duration, setDuration] = useState(String(Number(o?.durationMinutes ?? 60)));
  const [materials, setMaterials] = useState<Material[]>(o?.materials ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const grades = reference.data?.grades ?? [];
  const subjects = grades.find((g) => String(Number(g.number)) === grade)?.subjects ?? [];
  const outline = api.query.useQuery(
    'get',
    '/api/v1/curriculum/grades/{grade}/subjects/{code}',
    { params: { path: { grade: Number(grade), code: subject } } },
    { enabled: Boolean(grade && subject) }
  );
  const subStrands = outline.data?.strands.flatMap((s) => s.subStrands) ?? [];

  const teachers = api.query.useQuery(
    'get',
    '/api/v1/admin/classes/teachers',
    { params: { query: { grade: Number(grade), subject } } },
    { enabled: staff && Boolean(grade && subject) }
  );
  const teacherOptions = [
    ...(o?.teacher && !teachers.data?.some((t) => t.userId === o.teacher!.userId)
      ? [{ value: o.teacher.userId, label: o.teacher.name }]
      : []),
    ...(teachers.data ?? []).map((t) => ({ value: t.userId, label: t.name })),
  ];

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onSave({
        kind,
        title: title.trim(),
        description: description.trim() || null,
        grade: Number(grade),
        subjectCode: subject,
        topicIds: topics,
        capacity: kind === 'OneToOne' ? 1 : Number(capacity),
        durationMinutes: Number(duration),
        materialIds: materials.map((m) => m.id),
        teacherUserId: teacher || null,
      });
      toast.success(o ? 'Class saved.' : 'Class created. Publish it when you are ready.');
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (reference.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {o?.status === 'Published' ? (
        <Alert tone="info">
          Changes show to learners straight away. Classes already booked keep their time and length.
        </Alert>
      ) : null}
      <Card>
        <CardHeader title="About the class" />
        <CardBody className="flex flex-col gap-4">
          <Field label="Title" required hint="e.g. Fractions and decimals, Grade 6.">
            <Input
              value={title}
              maxLength={120}
              disabled={!editable}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field
            label="Description"
            optionalText="optional"
            hint="What you cover and who it suits."
          >
            <Textarea
              rows={4}
              value={description}
              maxLength={2000}
              disabled={!editable}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Grade" required>
              <Select
                value={grade}
                disabled={!editable}
                placeholder="Choose"
                options={grades.map((g) => ({ value: String(Number(g.number)), label: g.name }))}
                onValueChange={(v) => {
                  setGrade(v);
                  setSubject('');
                  setTopics([]);
                }}
              />
            </Field>
            <Field label="Subject" required>
              <Select
                value={subject}
                disabled={!editable || !grade}
                placeholder={grade ? 'Choose' : 'Choose a grade first'}
                options={subjects.map((s) => ({ value: s.code, label: s.name }))}
                onValueChange={(v) => {
                  setSubject(v);
                  setTopics([]);
                }}
              />
            </Field>
            <Field label="Length" required>
              <Select
                value={duration}
                disabled={!editable}
                options={DURATIONS.map((d) => ({ value: String(d), label: durationText(d) }))}
                onValueChange={setDuration}
              />
            </Field>
          </div>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-body text-ink mb-1 font-semibold">
              Sub-strands{' '}
              <span className="text-ink-3 font-normal">(optional, up to {MAX_TOPICS})</span>
            </legend>
            {!grade || !subject ? (
              <p className="text-body-s text-ink-3">
                Choose a grade and subject to see its sub-strands.
              </p>
            ) : outline.isPending ? (
              <Spinner />
            ) : subStrands.length === 0 ? (
              <p className="text-body-s text-ink-3">No sub-strands in the curriculum yet.</p>
            ) : (
              <div className="flex flex-col">
                {subStrands.map((s) => (
                  <Checkbox
                    key={s.id}
                    label={`${s.number} ${s.name}`}
                    checked={topics.includes(s.id)}
                    disabled={!editable || (!topics.includes(s.id) && topics.length >= MAX_TOPICS)}
                    onCheckedChange={(on) =>
                      setTopics(on === true ? [...topics, s.id] : topics.filter((t) => t !== s.id))
                    }
                  />
                ))}
              </div>
            )}
          </fieldset>
        </CardBody>
      </Card>
      {staff ? (
        <Card>
          <CardHeader
            title="Kind and teacher"
            description="Group classes hold up to 25 learners in sessions staff schedule. Teachers listed are active, approved for the grade and subject, and licensed."
          />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            <Field label="Kind" required hint={o ? "A class's kind can't change." : undefined}>
              <Select
                value={kind}
                disabled={Boolean(o) || !editable}
                onValueChange={(v) => setKind(v as ClassKind)}
                options={[
                  { value: 'OneToOne', label: CLASS_KINDS.OneToOne },
                  { value: 'Group', label: CLASS_KINDS.Group },
                ]}
              />
            </Field>
            {kind === 'Group' ? (
              <Field label="Learners per session" required hint="2 to 25.">
                <Input
                  type="number"
                  min={2}
                  max={25}
                  value={capacity}
                  disabled={!editable}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </Field>
            ) : null}
            <Field
              label="Teacher"
              optionalText={o?.status === 'Published' ? undefined : 'optional'}
            >
              <Select
                value={teacher || undefined}
                disabled={!editable || !grade || !subject}
                placeholder={
                  !grade || !subject
                    ? 'Choose a grade and subject first'
                    : teacherOptions.length === 0
                      ? 'No teacher can take this yet'
                      : 'Choose a teacher'
                }
                options={teacherOptions}
                onValueChange={setTeacher}
              />
            </Field>
          </CardBody>
        </Card>
      ) : null}
      <MaterialsCard
        staff={staff}
        materials={materials}
        editable={editable}
        onChange={setMaterials}
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {editable ? (
        <div>
          <Button
            loading={busy}
            disabled={!title.trim() || !grade || !subject}
            onClick={() => void save()}
          >
            {o ? 'Save changes' : 'Create class'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function MaterialsCard({
  materials,
  editable,
  onChange,
  staff,
}: {
  materials: Material[];
  editable: boolean;
  onChange: (materials: Material[]) => void;
  staff: boolean;
}) {
  const api = useApi();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const found = api.query.useQuery(
    'get',
    staff ? '/api/v1/admin/classes/materials' : `${MINE}/materials`,
    { params: { query: { search: term } } },
    { enabled: term.length > 0 }
  );
  const chosen = new Set(materials.map((m) => m.id));

  return (
    <Card>
      <CardHeader
        title="Materials"
        description="Published resources learners booked in can open before and after the class."
      />
      <CardBody className="flex flex-col gap-4">
        {materials.length === 0 ? (
          <p className="text-body-s text-ink-3">No materials added.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {materials.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span className="text-body text-ink">
                  {m.title}{' '}
                  <span className="text-ink-3 text-body-s">
                    {RESOURCE_TYPES[m.type].label} · {m.reference}
                    {m.available ? '' : ' · not available now'}
                  </span>
                </span>
                {editable ? (
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => onChange(materials.filter((x) => x.id !== m.id))}
                  >
                    Remove
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {editable && materials.length < MAX_MATERIALS ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setTerm(search.trim());
            }}
          >
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Find a resource" className="min-w-64 flex-1">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} />
              </Field>
              <Button type="submit" variant="neutral" leadingIcon={<Search aria-hidden="true" />}>
                Search
              </Button>
            </div>
            {term && found.isPending ? <Spinner /> : null}
            {found.isError ? <Alert tone="danger">{userMessage(found.error)}</Alert> : null}
            {found.data ? (
              found.data.length === 0 ? (
                <p className="text-body-s text-ink-3">Nothing matches “{term}”.</p>
              ) : (
                <ul className="divide-line border-line flex flex-col divide-y rounded-md border">
                  {found.data.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="text-body-s text-ink">
                        {m.title} · {RESOURCE_TYPES[m.type].label} · {m.reference}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={chosen.has(m.id)}
                        onClick={() => onChange([...materials, m])}
                      >
                        {chosen.has(m.id) ? 'Added' : 'Add'}
                      </Button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </form>
        ) : null}
      </CardBody>
    </Card>
  );
}
