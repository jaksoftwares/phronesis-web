'use client';

import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { RESOURCE_TYPES } from '@/features/content/content';
import { useReferenceData } from '@/features/people/reference';
import { BlockTeacherButton } from '@/features/safeguarding/my-safety';
import { ReportConcern } from '@/features/safeguarding/report-concern';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { CLASS_KINDS, durationText, type ClassKind, type ClassOffering } from './classes';
import { SessionChooser, TimeChooser } from './class-times';

/** Where the person books from: their own account, or the family area for learners linked to them. */
export type ClassArea = 'learn' | 'family';

const PAGE_SIZE = 12;
const ANY = 'any';

/** Learn or Family → Classes: published classes, by grade, subject and kind. */
export function ClassCatalogue({ area }: { area: ClassArea }) {
  const api = useApi();
  const reference = useReferenceData();
  const [grade, setGrade] = useState(ANY);
  const [subject, setSubject] = useState(ANY);
  const [kind, setKind] = useState(ANY);
  const [page, setPage] = useState(1);
  const classes = api.query.useQuery('get', '/api/v1/classes', {
    params: {
      query: {
        grade: grade === ANY ? undefined : Number(grade),
        subject: subject === ANY ? undefined : subject,
        kind: kind === ANY ? undefined : (kind as ClassKind),
        page,
        size: PAGE_SIZE,
      },
    },
  });
  const grades = reference.data?.grades ?? [];
  const subjects = [
    ...new Map(
      grades
        .filter((g) => grade === ANY || String(Number(g.number)) === grade)
        .flatMap((g) => g.subjects)
        .map((s) => [s.code, s])
    ).values(),
  ];
  const pagination = classes.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Classes"
        description={
          area === 'family'
            ? 'Live online classes with our teachers, over Google Meet. Book one for a learner linked to you. A one-to-one class uses one of their session credits; group classes need a plan that includes them.'
            : 'Live online classes with our teachers, over Google Meet. A one-to-one class uses one session credit; group classes need a plan that includes them.'
        }
        actions={
          <Button variant="neutral" asChild>
            <NextLink href={`/${area}/classes/bookings`}>
              {area === 'family' ? 'Booked classes' : 'My schedule'}
            </NextLink>
          </Button>
        }
      />
      <div className="mb-6 grid max-w-4xl gap-4 sm:grid-cols-3">
        <Field label="Grade">
          <Select
            value={grade}
            onValueChange={(v) => {
              setGrade(v);
              setSubject(ANY);
              setPage(1);
            }}
            options={[
              { value: ANY, label: 'Any grade' },
              ...grades.map((g) => ({ value: String(Number(g.number)), label: g.name })),
            ]}
          />
        </Field>
        <Field label="Subject">
          <Select
            value={subject}
            onValueChange={(v) => {
              setSubject(v);
              setPage(1);
            }}
            options={[
              { value: ANY, label: 'Any subject' },
              ...subjects.map((s) => ({ value: s.code, label: s.name })),
            ]}
          />
        </Field>
        <Field label="Kind">
          <Select
            value={kind}
            onValueChange={(v) => {
              setKind(v);
              setPage(1);
            }}
            options={[
              { value: ANY, label: 'One-to-one and group' },
              { value: 'OneToOne', label: CLASS_KINDS.OneToOne },
              { value: 'Group', label: CLASS_KINDS.Group },
            ]}
          />
        </Field>
      </div>
      {classes.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : classes.isError ? (
        <ErrorState error={classes.error} onRetry={() => void classes.refetch()} />
      ) : classes.data.data.length === 0 ? (
        <EmptyState title="No classes match">
          Try another grade or subject. New classes are added as teachers join.
        </EmptyState>
      ) : (
        <div className="flex max-w-4xl flex-col gap-4">
          <ul className="grid gap-4 sm:grid-cols-2">
            {classes.data.data.map((c) => (
              <li
                key={c.id}
                className="border-line bg-paper flex flex-col gap-2 rounded-lg border px-5 py-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <TextLink href={`/${area}/classes/${c.id}`} className="text-body-l font-semibold">
                    {c.title}
                  </TextLink>
                  <Badge tone={c.kind === 'Group' ? 'gold' : 'brand'}>{CLASS_KINDS[c.kind]}</Badge>
                </div>
                <p className="text-body-s text-ink-2">
                  Grade {Number(c.grade)} · {c.subject.name} ·{' '}
                  {durationText(Number(c.durationMinutes))}
                  {c.kind === 'Group' ? ` · Up to ${Number(c.capacity)} learners` : ''}
                </p>
                {c.teacher ? <p className="text-body-s text-ink-2">With {c.teacher.name}</p> : null}
              </li>
            ))}
          </ul>
          {pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              itemLabel="classes"
              onPageChange={setPage}
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** One published class: what it covers, and booking a time or a place. */
export function ClassDetail({ id, area }: { id: string; area: ClassArea }) {
  const api = useApi();
  const offering = api.query.useQuery('get', '/api/v1/classes/{id}', {
    params: { path: { id } },
  });
  const crumbs = (
    <Breadcrumbs
      items={[
        { label: 'Classes', href: `/${area}/classes` },
        { label: offering.data?.title ?? 'Class' },
      ]}
    />
  );

  if (offering.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (offering.isError)
    return <ErrorState error={offering.error} onRetry={() => void offering.refetch()} />;
  const o = offering.data;

  return (
    <>
      <PageHeader
        breadcrumbs={crumbs}
        title={o.title}
        description={`${CLASS_KINDS[o.kind]} · Grade ${Number(o.grade)} · ${o.subject.name} · ${durationText(Number(o.durationMinutes))}${o.teacher ? ` · With ${o.teacher.name}` : ''}`}
      />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="About the class" />
            <CardBody className="flex flex-col gap-4">
              {o.description ? (
                <p className="text-body text-ink whitespace-pre-line">{o.description}</p>
              ) : (
                <p className="text-body-s text-ink-3">
                  The teacher hasn&apos;t added a description.
                </p>
              )}
              {o.topics.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <h3 className="text-body text-ink font-semibold">Covers</h3>
                  <ul className="text-body-s text-ink-2 list-disc pl-5">
                    {o.topics.map((t) => (
                      <li key={t.id}>
                        {t.number} {t.name}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {o.materials.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <h3 className="text-body text-ink font-semibold">Materials</h3>
                  <ul className="text-body-s text-ink-2 list-disc pl-5">
                    {o.materials.map((m) => (
                      <li key={m.id}>
                        {m.title} ({RESOURCE_TYPES[m.type].label})
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardBody>
          </Card>
          {o.teacher ? (
            <div className="flex flex-wrap gap-2">
              <ReportConcern subject="Person" subjectId={o.teacher.userId} about={o.teacher.name} />
              <BlockTeacherButton teacher={o.teacher} area={area} />
            </div>
          ) : null}
        </div>
        <BookingPanel offering={o} area={area} />
      </div>
    </>
  );
}

function BookingPanel({ offering: o, area }: { offering: ClassOffering; area: ClassArea }) {
  const api = useApi();
  const router = useRouter();
  const linked = api.query.useQuery(
    'get',
    '/api/v1/me/linked-learners',
    {},
    { enabled: area === 'family' }
  );
  const learners = (linked.data ?? []).filter((l) => l.status === 'Active' && l.learnerId);
  const [learner, setLearner] = useState<string | null>(null);
  const forLearner = learner ?? (learners.length === 1 ? learners[0]!.learnerId! : null);
  const [choice, setChoice] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const oneToOne = o.kind === 'OneToOne';

  async function book() {
    if (!choice) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.POST('/api/v1/classes/{id}/bookings', {
        params: { path: { id: o.id } },
        body: {
          startsAt: oneToOne ? choice : null,
          sessionId: oneToOne ? null : choice,
          forLearnerId: area === 'family' ? forLearner : null,
          note: note.trim() || null,
        },
      });
      if (data) {
        toast.success(
          oneToOne
            ? `Requested. ${o.teacher?.name ?? 'The teacher'} confirms it soon; you'll get an email.`
            : 'Booked. You will get the joining link before the class.'
        );
        router.push(`/${area}/classes/bookings/${data.id}`);
      }
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="self-start">
      <CardHeader
        title={oneToOne ? 'Choose a time' : 'Choose a session'}
        description={
          oneToOne
            ? 'Times are Nairobi time (EAT). The teacher confirms the request, then one session credit is used.'
            : 'Your place is booked straight away. Group classes need a plan that includes them.'
        }
      />
      <CardBody className="flex flex-col gap-4">
        {area === 'family' ? (
          linked.isPending ? (
            <Skeleton className="h-11 w-full" />
          ) : learners.length === 0 ? (
            <Alert tone="info">
              Link a learner to your account first, from{' '}
              <TextLink href="/family">Your learners</TextLink>.
            </Alert>
          ) : (
            <Field label="Learner" required>
              <Select
                value={forLearner ?? undefined}
                placeholder="Choose a learner"
                onValueChange={setLearner}
                options={learners.map((l) => ({ value: l.learnerId!, label: l.name ?? 'Learner' }))}
              />
            </Field>
          )
        ) : null}
        {oneToOne ? (
          <TimeChooser offeringId={o.id} value={choice} onChange={setChoice} />
        ) : (
          <SessionChooser offeringId={o.id} value={choice} onChange={setChoice} />
        )}
        {choice && oneToOne ? (
          <p className="text-body-s text-ink-2">Chosen: {formatDateTime(choice)}</p>
        ) : null}
        <Field label="Note for the teacher" optionalText="optional" hint="What to focus on.">
          <Textarea
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Button
          loading={busy}
          disabled={!choice || (area === 'family' && !forLearner)}
          onClick={() => void book()}
        >
          {oneToOne ? 'Request this time' : 'Book a place'}
        </Button>
        {oneToOne ? (
          <p className="text-body-s text-ink-3">
            Cancel 24 hours or more before the class and the credit comes back.
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
