'use client';

import { Lock } from 'lucide-react';
import NextLink from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import {
  EXAM_KINDS,
  RESOURCE_TYPES,
  isVideoType,
  minutesLabel,
  type ResourceType,
} from '@/features/content/content';
import { FileView } from '@/features/content/shared';
import { authorsLabel } from '@/features/content/team';
import { useReferenceData } from '@/features/people/reference';
import { ReportConcern } from '@/features/safeguarding/report-concern';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import { usePermission } from '@/lib/session/session-provider';
import { AssessmentPanel } from './attempt-player';

type Card = components['schemas']['LibraryCard'];
type Access = components['schemas']['AccessDecision'];
type Facet = components['schemas']['FacetCount'];
type Sort = NonNullable<components['schemas']['LibrarySort']>;

const ANY = 'any';
const SORTS: readonly { value: Sort; label: string }[] = [
  { value: 'Relevance', label: 'Best match' },
  { value: 'Newest', label: 'Newest' },
  { value: 'Popular', label: 'Most opened' },
  { value: 'Title', label: 'Title' },
];

/** What a card or page says the learner can open. */
export function accessLabel(a: Access): { label: string; tone: 'success' | 'gold' | 'neutral' } {
  if (a.level === 'Free') return { label: 'Free', tone: 'success' };
  if (a.mode === 'Full') return { label: 'Premium', tone: 'gold' };
  if (a.mode === 'Preview') return { label: 'Premium · preview', tone: 'gold' };
  return { label: 'Premium', tone: 'neutral' };
}

function ResourceCard({ card }: { card: Card }) {
  const access = accessLabel(card.access);
  return (
    <li>
      <Card className="flex h-full flex-col">
        <CardBody className="flex h-full flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{RESOURCE_TYPES[card.type].label}</Badge>
            <Badge tone={access.tone}>
              {card.access.mode === 'Locked' ? <Lock aria-hidden className="size-3" /> : null}
              {access.label}
            </Badge>
            {card.featured ? <Badge tone="brand">Featured</Badge> : null}
          </div>
          <h3 className="text-body text-ink font-semibold">
            <NextLink
              href={`/learn/library/${card.id}`}
              className="hover:text-crimson hover:underline"
            >
              {card.title}
            </NextLink>
          </h3>
          {card.summary ? <p className="text-body-s text-ink-2">{card.summary}</p> : null}
          <p className="text-body-s text-ink-3 mt-auto">
            {[
              card.grades.map((g) => `Grade ${Number(g)}`).join(', '),
              card.subjects.map((s) => s.name).join(', '),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </CardBody>
      </Card>
    </li>
  );
}

function CardGrid({ cards, label }: { cards: readonly Card[]; label: string }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label={label}>
      {cards.map((c) => (
        <ResourceCard key={c.id} card={c} />
      ))}
    </ul>
  );
}

const withCount = (label: string, facets: readonly Facet[] | undefined, value: string) => {
  const count = facets?.find((f) => f.value === value)?.count;
  return count != null ? `${label} (${Number(count)})` : label;
};

/** Learn → Library: search published resources, filter them, and find featured, popular and new ones. */
export function Library() {
  const api = useApi();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const reference = useReferenceData();
  const q = params.get('q') ?? '';
  const grade = params.get('grade');
  const subject = params.get('subject');
  const topic = params.get('topic');
  const type = params.get('type') as ResourceType | null;
  const access = params.get('access') as 'Free' | 'Premium' | null;
  const sort = (params.get('sort') as Sort | null) ?? 'Relevance';
  const page = Number(params.get('page') ?? '1') || 1;
  const [text, setText] = useState(q);
  const browsing = !q && !grade && !subject && !topic && !type && !access;

  const search = api.query.useQuery('get', '/api/v1/library/search', {
    params: {
      query: {
        q: q || undefined,
        grade: grade ? Number(grade) : undefined,
        subject: subject ?? undefined,
        topic: topic ?? undefined,
        type: type ?? undefined,
        access: access ?? undefined,
        sort,
        page,
        size: 24,
      },
    },
  });
  const featured = api.query.useQuery(
    'get',
    '/api/v1/library/lists/{list}',
    { params: { path: { list: 'Featured' }, query: { limit: 6 } } },
    { enabled: browsing }
  );
  const popular = api.query.useQuery(
    'get',
    '/api/v1/library/lists/{list}',
    { params: { path: { list: 'Popular' }, query: { limit: 6 } } },
    { enabled: browsing }
  );

  /** Puts the search in the address, so it can be shared and survives going back. */
  function go(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value == null || value === '' || value === ANY) next.delete(key);
      else next.set(key, value);
    }
    if (!('page' in changes)) next.delete('page');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  const facets = search.data?.facets;
  const grades = reference.data?.grades ?? [];
  const subjects = [
    ...new Map(
      grades
        .filter((g) => !grade || Number(g.number) === Number(grade))
        .flatMap((g) => g.subjects)
        .map((s) => [s.code, s])
    ).values(),
  ];
  const total = Number(search.data?.total ?? 0);
  const size = Number(search.data?.size ?? 24);

  return (
    <>
      <PageHeader
        title="Library"
        description="Notes, past papers, worksheets and videos for your grades and subjects, checked by Phronesis' reviewers."
      />
      <form
        role="search"
        className="mb-4 flex max-w-3xl flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: text.trim() || null, sort: text.trim() ? sort : null });
        }}
      >
        <Field label="Search the library" className="min-w-0 flex-1">
          <Input
            value={text}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. fractions, photosynthesis, 2023 paper 1"
          />
        </Field>
        <Button type="submit">Search</Button>
      </form>
      <div className="mb-6 grid max-w-5xl gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Grade">
          <Select
            options={[
              { value: ANY, label: 'Any grade' },
              ...grades.map((g) => ({
                value: String(g.number),
                label: withCount(g.name, facets?.grades, String(g.number)),
              })),
            ]}
            value={grade ?? ANY}
            onValueChange={(v) => go({ grade: v, subject: null, topic: null })}
          />
        </Field>
        <Field label="Subject">
          <Select
            options={[
              { value: ANY, label: 'Any subject' },
              ...subjects.map((s) => ({
                value: s.code,
                label: withCount(s.name, facets?.subjects, s.code),
              })),
            ]}
            value={subject ?? ANY}
            onValueChange={(v) => go({ subject: v, topic: null })}
          />
        </Field>
        <Field label="Kind">
          <Select
            options={[
              { value: ANY, label: 'Any kind' },
              ...(Object.keys(RESOURCE_TYPES) as ResourceType[])
                .filter(
                  (t) => t !== 'MarkingScheme' && t !== 'TeacherResource' && t !== 'ClassMaterial'
                )
                .map((t) => ({
                  value: t,
                  label: withCount(RESOURCE_TYPES[t].label, facets?.types, t),
                })),
            ]}
            value={type ?? ANY}
            onValueChange={(v) => go({ type: v })}
          />
        </Field>
        <Field label="Access">
          <Select
            options={[
              { value: ANY, label: 'Free and premium' },
              { value: 'Free', label: withCount('Free', facets?.access, 'Free') },
              { value: 'Premium', label: withCount('Premium', facets?.access, 'Premium') },
            ]}
            value={access ?? ANY}
            onValueChange={(v) => go({ access: v })}
          />
        </Field>
        <Field label="Order">
          <Select options={SORTS} value={sort} onValueChange={(v) => go({ sort: v })} />
        </Field>
      </div>
      {topic ? (
        <p className="text-body-s text-ink-2 mb-4">
          Showing resources for one sub-strand.{' '}
          <button
            type="button"
            className="text-crimson font-semibold hover:underline"
            onClick={() => go({ topic: null })}
          >
            Show the whole subject
          </button>
        </p>
      ) : null}

      {browsing && featured.data && featured.data.length > 0 ? (
        <section className="mb-8" aria-labelledby="featured-heading">
          <h2 id="featured-heading" className="text-h3 text-ink mb-3 font-semibold">
            Featured
          </h2>
          <CardGrid cards={featured.data} label="Featured resources" />
        </section>
      ) : null}
      {browsing && popular.data && popular.data.length > 0 ? (
        <section className="mb-8" aria-labelledby="popular-heading">
          <h2 id="popular-heading" className="text-h3 text-ink mb-3 font-semibold">
            Popular this month
          </h2>
          <CardGrid cards={popular.data} label="Popular resources" />
        </section>
      ) : null}

      <section aria-labelledby="results-heading">
        <h2 id="results-heading" className="text-h3 text-ink mb-3 font-semibold">
          {browsing ? 'Newest' : 'Results'}
        </h2>
        {search.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : search.isError ? (
          <ErrorState error={search.error} onRetry={() => void search.refetch()} />
        ) : search.data.items.length === 0 ? (
          <EmptyState title={browsing ? 'Nothing published yet' : 'Nothing found'}>
            {browsing
              ? 'Resources appear here once they are published.'
              : 'Try fewer words or another filter.'}
          </EmptyState>
        ) : (
          <>
            <p className="text-body-s text-ink-3 mb-3" aria-live="polite">
              {total} {total === 1 ? 'resource' : 'resources'}
            </p>
            <CardGrid
              cards={search.data.items}
              label={browsing ? 'Newest resources' : 'Search results'}
            />
            {total > size ? (
              <Pagination
                className="mt-5"
                page={page}
                totalPages={Math.ceil(total / size)}
                totalItems={total}
                onPageChange={(p) => go({ page: String(p) })}
                itemLabel="resources"
              />
            ) : null}
          </>
        )}
      </section>
    </>
  );
}

/** Learn → Library → one resource: what it is, and the document or video, its preview, or why it's closed. */
export function LibraryResourceView({ id }: { id: string }) {
  const api = useApi();
  const resource = api.query.useQuery('get', '/api/v1/library/resources/{id}', {
    params: { path: { id } },
  });
  const tracks = usePermission('learning.workspace');
  const opened =
    resource.data != null && resource.data.access.mode !== 'Locked' && !resource.data.assessment;
  const [finished, setFinished] = useState(false);

  // Learners' activity (P6.2): an opening, then time in one-minute chunks while the page is visible.
  useEffect(() => {
    if (!tracks || !opened) return;
    const report = (kind: 'Opened' | 'TimeSpent' | 'Completed', seconds?: number) =>
      api.fetch
        .POST('/api/v1/me/learning/resources/{resourceId}/activity', {
          params: { path: { resourceId: id } },
          body: { kind, seconds: seconds ?? null },
        })
        .catch(() => undefined);
    void report('Opened');
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void report('TimeSpent', 60);
    }, 60000);
    return () => window.clearInterval(timer);
  }, [api, id, tracks, opened]);

  async function markFinished() {
    try {
      await api.fetch.POST('/api/v1/me/learning/resources/{resourceId}/activity', {
        params: { path: { resourceId: id } },
        body: { kind: 'Completed', seconds: null },
      });
      setFinished(true);
    } catch {
      setFinished(false);
    }
  }

  if (resource.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (resource.isError)
    return <ErrorState error={resource.error} onRetry={() => void resource.refetch()} />;
  const r = resource.data;
  const access = accessLabel(r.access);
  const c = r.classification;

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[{ label: 'Library', href: '/learn/library' }, { label: r.title }]}
      />
      <PageHeader title={r.title} description={r.description ?? undefined} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge>{RESOURCE_TYPES[r.type].label}</Badge>
        <Badge tone={access.tone}>{access.label}</Badge>
        <span className="text-body-s text-ink-3">
          {r.reference} · by {authorsLabel(r)} · published {formatDate(r.publishedAt)}
        </span>
        <ReportConcern subject="Resource" subjectId={r.id} about={r.title} />
      </div>

      <div className="grid max-w-6xl gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        {r.assessment ? (
          r.access.mode === 'Full' ? (
            <AssessmentPanel resourceId={r.id} assessment={r.assessment} />
          ) : (
            <Card>
              <CardBody className="flex flex-col items-start gap-2 py-8" role="status">
                <Lock aria-hidden className="text-ink-3 size-8" />
                <p className="text-body text-ink font-semibold">This is a premium assessment</p>
                <p className="text-body-s text-ink-2">
                  {r.access.reason === 'SignInRequired'
                    ? 'Sign in to take it with a plan that includes it.'
                    : 'You can take it with a Phronesis plan that includes premium resources.'}
                </p>
              </CardBody>
            </Card>
          )
        ) : (
          <Card>
            <CardHeader title={isVideoType(r.type) ? 'Watch' : 'Read'} />
            <CardBody className="flex flex-col gap-3">
              {r.access.mode === 'Locked' ? (
                <div className="flex flex-col items-start gap-2 py-8" role="status">
                  <Lock aria-hidden className="text-ink-3 size-8" />
                  <p className="text-body text-ink font-semibold">This is a premium resource</p>
                  <p className="text-body-s text-ink-2">
                    {r.access.reason === 'SignInRequired'
                      ? 'Sign in to see it with a plan that includes it.'
                      : 'It opens with a Phronesis plan that includes premium resources.'}
                  </p>
                </div>
              ) : (
                <>
                  {r.access.mode === 'Preview' ? (
                    <Alert tone="info" title="You're seeing a preview">
                      {r.access.previewPages != null
                        ? `The first ${Number(r.access.previewPages)} ${Number(r.access.previewPages) === 1 ? 'page' : 'pages'}. The whole resource opens with a plan that includes premium resources.`
                        : `A ${minutesLabel(Number(r.access.previewSeconds ?? 0))} clip. The whole video plays with a plan that includes premium resources.`}
                    </Alert>
                  ) : null}
                  <FileView
                    viewKey={`${r.id}:${Number(r.version)}:${r.access.mode}`}
                    title={r.title}
                    load={async () =>
                      (
                        await api.fetch.GET('/api/v1/library/resources/{id}/file-link', {
                          params: { path: { id } },
                        })
                      ).data
                    }
                  />
                  {!isVideoType(r.type) ? (
                    <p className="text-body-s text-ink-3">
                      {r.access.mode === 'Full' && r.type === 'Exercise'
                        ? 'Your copy carries your name. Download it to work on.'
                        : 'Your copy carries your name and is for you only.'}
                    </p>
                  ) : null}
                  {tracks && r.access.mode === 'Full' ? (
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={finished}
                        onClick={() => void markFinished()}
                      >
                        {finished ? 'Marked as finished' : "I've finished this"}
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader title="About it" />
          <CardBody>
            <dl className="flex flex-col gap-3">
              {r.exam ? (
                <div className="flex flex-col">
                  <dt className="text-body-s text-ink-3">Exam</dt>
                  <dd className="text-body text-ink">
                    {[
                      EXAM_KINDS[r.exam.kind],
                      String(r.exam.year),
                      r.exam.term != null ? `Term ${Number(r.exam.term)}` : null,
                      r.exam.paperNumber != null ? `Paper ${Number(r.exam.paperNumber)}` : null,
                      `${Number(r.exam.durationMinutes)} minutes`,
                      `${Number(r.exam.totalMarks)} marks`,
                      r.exam.source,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </dd>
                </div>
              ) : null}
              <div className="flex flex-col">
                <dt className="text-body-s text-ink-3">Grades and subjects</dt>
                <dd className="text-body text-ink">
                  {[
                    c.grades.map((g) => `Grade ${Number(g)}`).join(', '),
                    c.subjects.map((s) => s.name).join(', '),
                  ]
                    .filter(Boolean)
                    .join(' · ') || '–'}
                </dd>
              </div>
              {c.topics.length > 0 ? (
                <div className="flex flex-col">
                  <dt className="text-body-s text-ink-3">Sub-strands</dt>
                  <dd>
                    <ul className="text-body text-ink flex flex-col gap-1">
                      {c.topics.map((t) => (
                        <li key={t.id}>
                          <NextLink
                            className="text-crimson hover:underline"
                            href={`/learn/library?grade=${Number(t.grade)}&subject=${t.subjectCode}&topic=${t.id}`}
                          >
                            {t.number} {t.name}
                          </NextLink>
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
              {c.objectives.length > 0 ? (
                <div className="flex flex-col">
                  <dt className="text-body-s text-ink-3">Helps you to</dt>
                  <dd>
                    <ul className="text-body-s text-ink list-disc pl-5">
                      {c.objectives.map((o) => (
                        <li key={o.id}>{o.text}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
