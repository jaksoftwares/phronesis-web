'use client';

import { BookmarkCheck, CheckCircle2, Clock, FileText, PlayCircle, Trophy } from 'lucide-react';
import NextLink from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge, Card, CardBody, CardHeader, ProgressBar, Skeleton } from '@/components/ui/display';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { UpcomingClassesCard } from '@/features/classes/upcoming-classes';
import { RESOURCE_TYPES } from '@/features/content/content';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import { AssignedWorkCard } from './assigned-work';

type Resource = components['schemas']['WorkspaceResource'];
type Attempt = components['schemas']['RecentAttempt'];
type Report = components['schemas']['LearnerProgressReport'];

/** "12 min", "1 h 5 min": roughly how long, for time spent. */
export function spentLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function percent(score: number, total: number): number {
  return total > 0 ? Math.round((score * 100) / total) : 0;
}

export const ATTEMPT_STATUS: Record<
  Attempt['status'],
  { label: string; tone: 'neutral' | 'gold' | 'success' }
> = {
  InProgress: { label: 'In progress', tone: 'neutral' },
  AwaitingGrading: { label: 'Being marked', tone: 'gold' },
  Completed: { label: 'Marked', tone: 'success' },
};

function ResourceRow({ r }: { r: Resource }) {
  return (
    <li className="border-line flex items-center gap-3 border-b py-3 last:border-b-0">
      {r.type === 'Video' || r.type === 'Animation' ? (
        <PlayCircle aria-hidden className="text-ink-3 size-5 shrink-0" />
      ) : (
        <FileText aria-hidden className="text-ink-3 size-5 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <NextLink
          href={`/learn/library/${r.resourceId}`}
          className="text-body text-ink hover:text-crimson font-semibold hover:underline"
        >
          {r.title}
        </NextLink>
        <p className="text-body-s text-ink-3">
          {[
            RESOURCE_TYPES[r.type].label,
            Number(r.secondsSpent) > 0 ? spentLabel(Number(r.secondsSpent)) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      {r.completedAt ? (
        <Badge tone="success">
          <CheckCircle2 aria-hidden className="size-3" /> Finished
        </Badge>
      ) : null}
      {r.bookmarked ? <BookmarkCheck aria-label="Saved" className="text-gold size-4" /> : null}
    </li>
  );
}

/** Learn → Home: where to pick up, what was marked, and how each subject is going. */
export function Dashboard() {
  const api = useApi();
  const { session } = useSession();
  const dashboard = api.query.useQuery('get', '/api/v1/me/learning');

  if (dashboard.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (dashboard.isError)
    return <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />;
  const d = dashboard.data;
  const firstName = session?.user.displayName.split(' ')[0];
  const nothingYet = d.recentlyViewed.length === 0 && d.recentAttempts.length === 0;

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : 'Your learning'}
        description="Pick up where you left off, see your marks, and keep an eye on each subject."
      />
      {nothingYet ? (
        <EmptyState title="Nothing started yet">
          Open the{' '}
          <NextLink className="text-crimson font-semibold hover:underline" href="/learn/library">
            library
          </NextLink>{' '}
          to find notes, videos and practice for your subjects.
        </EmptyState>
      ) : null}
      <div className="grid max-w-6xl gap-5 lg:grid-cols-2">
        <UpcomingClassesCard />
        <AssignedWorkCard />
        {d.continueLearning.length > 0 ? (
          <Card>
            <CardHeader title="Continue learning" />
            <CardBody>
              <ul aria-label="Continue learning">
                {d.continueLearning.map((r) => (
                  <ResourceRow key={r.resourceId} r={r} />
                ))}
              </ul>
            </CardBody>
          </Card>
        ) : null}

        {d.recentAttempts.length > 0 ? (
          <Card>
            <CardHeader title="Recent assessments" />
            <CardBody>
              <ul aria-label="Recent assessments">
                {d.recentAttempts.map((a) => {
                  const status = ATTEMPT_STATUS[a.status];
                  return (
                    <li
                      key={a.attemptId}
                      className="border-line flex items-center gap-3 border-b py-3 last:border-b-0"
                    >
                      <Trophy aria-hidden className="text-ink-3 size-5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <NextLink
                          href={`/learn/attempts/${a.attemptId}`}
                          className="text-body text-ink hover:text-crimson font-semibold hover:underline"
                        >
                          {a.title}
                        </NextLink>
                        <p className="text-body-s text-ink-3">Started {formatDate(a.startedAt)}</p>
                      </div>
                      {a.score != null ? (
                        <span className="text-body text-ink font-semibold tabular-nums">
                          {Number(a.score)}/{Number(a.totalMarks)}
                        </span>
                      ) : null}
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        ) : null}

        {d.subjects.length > 0 ? (
          <Card className="lg:col-span-2">
            <CardHeader
              title="Your subjects"
              action={
                <NextLink
                  href="/learn/progress"
                  className="text-body-s text-crimson font-semibold hover:underline"
                >
                  See your progress
                </NextLink>
              }
            />
            <CardBody>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Your subjects">
                {d.subjects.map((s) => (
                  <li key={s.code} className="flex flex-col gap-1">
                    <ProgressBar
                      label={s.name}
                      value={Number(s.resourcesCompleted)}
                      max={Math.max(Number(s.resourcesAvailable), 1)}
                      tone="success"
                    />
                    <p className="text-body-s text-ink-3">
                      {Number(s.resourcesCompleted)} of {Number(s.resourcesAvailable)} resources
                      finished ·{' '}
                      <NextLink
                        href={`/learn/progress/${s.code}`}
                        className="text-crimson hover:underline"
                      >
                        by sub-strand
                      </NextLink>
                    </p>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        ) : null}

        {d.recentlyViewed.length > 0 ? (
          <Card>
            <CardHeader title="Recently viewed" />
            <CardBody>
              <ul aria-label="Recently viewed">
                {d.recentlyViewed.map((r) => (
                  <ResourceRow key={r.resourceId} r={r} />
                ))}
              </ul>
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}

function Mastery({ value }: { value: number | null | undefined }) {
  return value == null ? (
    <span className="text-ink-3">No assessment yet</span>
  ) : (
    <span className="text-ink font-semibold tabular-nums">{Number(value)}%</span>
  );
}

/** The progress report, as the learner, a guardian, a teacher or staff see it. */
export function ProgressReport({
  report,
  subjectHref,
}: {
  report: Report;
  subjectHref?: (code: string) => string;
}) {
  return (
    <div className="grid max-w-6xl gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader title="Subjects" />
          <CardBody>
            {report.subjects.length === 0 ? (
              <p className="text-body-s text-ink-3">No subjects chosen yet.</p>
            ) : (
              <ul className="flex flex-col gap-5" aria-label="Subjects">
                {report.subjects.map((s) => (
                  <li key={s.code} className="flex flex-col gap-2">
                    <ProgressBar
                      label={s.name}
                      value={Number(s.resourcesCompleted)}
                      max={Math.max(Number(s.resourcesAvailable), 1)}
                      tone="success"
                    />
                    <dl className="text-body-s text-ink-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                      <div>
                        <dt className="text-ink-3">Finished</dt>
                        <dd>
                          {Number(s.resourcesCompleted)} of {Number(s.resourcesAvailable)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-3">Mastery</dt>
                        <dd>
                          <Mastery
                            value={s.masteryPercent == null ? null : Number(s.masteryPercent)}
                          />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-3">Average score</dt>
                        <dd>
                          <Mastery
                            value={
                              s.averageScorePercent == null ? null : Number(s.averageScorePercent)
                            }
                          />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-3">Assessments</dt>
                        <dd>{Number(s.assessmentsCompleted)}</dd>
                      </div>
                    </dl>
                    {subjectHref ? (
                      <NextLink
                        href={subjectHref(s.code)}
                        className="text-body-s text-crimson font-semibold hover:underline"
                      >
                        {s.name} by sub-strand
                      </NextLink>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Assessment results" />
          <CardBody>
            {report.assessments.length === 0 ? (
              <p className="text-body-s text-ink-3">No assessments marked yet.</p>
            ) : (
              <ul aria-label="Assessment results">
                {report.assessments.map((a) => (
                  <li
                    key={a.attemptId}
                    className="border-line flex items-center gap-3 border-b py-2.5 last:border-b-0"
                  >
                    <span className="text-body text-ink min-w-0 flex-1">{a.title}</span>
                    <span className="text-body-s text-ink-3">{formatDate(a.completedAt)}</span>
                    <Badge tone={Number(a.scorePercent) >= 50 ? 'success' : 'gold'}>
                      {Number(a.scorePercent)}%
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Timeline" />
        <CardBody>
          {report.timeline.length === 0 ? (
            <p className="text-body-s text-ink-3">
              Finished resources and assessments appear here.
            </p>
          ) : (
            <ol
              className="border-line ml-2 flex flex-col gap-4 border-l pl-4"
              aria-label="Timeline"
            >
              {report.timeline.map((e, i) => (
                <li key={`${e.resourceId}-${e.kind}-${i}`} className="relative">
                  <span
                    aria-hidden
                    className="bg-crimson absolute top-1.5 -left-[1.3rem] size-2 rounded-full"
                  />
                  <p className="text-body-s text-ink-3">
                    <Clock aria-hidden className="mr-1 inline size-3" />
                    {formatDate(e.at)}
                  </p>
                  <p className="text-body text-ink">
                    {e.kind === 'AssessmentCompleted' ? 'Assessment marked: ' : 'Finished: '}
                    {e.title}
                    {e.scorePercent != null ? ` (${Number(e.scorePercent)}%)` : ''}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/** Learn → Progress: the learner's own report. */
export function MyProgress() {
  const api = useApi();
  const report = api.query.useQuery('get', '/api/v1/me/learning/progress');
  if (report.isPending) return <Skeleton className="h-96 w-full max-w-5xl" />;
  if (report.isError)
    return <ErrorState error={report.error} onRetry={() => void report.refetch()} />;
  return (
    <>
      <PageHeader
        title="Your progress"
        description="How much of each subject you've finished, how your assessments went, and what you did when."
      />
      <ProgressReport report={report.data} subjectHref={(code) => `/learn/progress/${code}`} />
    </>
  );
}

/** Learn → Progress → a subject, sub-strand by sub-strand. */
export function SubjectProgressView({ code }: { code: string }) {
  const api = useApi();
  const progress = api.query.useQuery('get', '/api/v1/me/learning/subjects/{code}/progress', {
    params: { path: { code } },
  });
  if (progress.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (progress.isError)
    return <ErrorState error={progress.error} onRetry={() => void progress.refetch()} />;
  const p = progress.data;
  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[{ label: 'Progress', href: '/learn/progress' }, { label: p.subjectName }]}
      />
      <PageHeader
        title={`${p.subjectName}, Grade ${Number(p.grade)}`}
        description="Each sub-strand: resources you've finished, and your best assessment score there."
      />
      {p.topics.length === 0 ? (
        <EmptyState title="No sub-strands yet">
          {"This subject's outline hasn't been published."}
        </EmptyState>
      ) : (
        <Card className="max-w-4xl">
          <CardBody>
            <ul className="flex flex-col" aria-label="Sub-strands">
              {p.topics.map((t) => (
                <li
                  key={t.subStrandId}
                  className="border-line flex flex-col gap-2 border-b py-4 last:border-b-0 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <ProgressBar
                      label={`${t.number} ${t.name}`}
                      value={Number(t.resourcesCompleted)}
                      max={Math.max(Number(t.resourcesAvailable), 1)}
                      tone="success"
                    />
                    <p className="text-body-s text-ink-3 mt-1">
                      {Number(t.resourcesAvailable) === 0
                        ? 'No resources yet'
                        : `${Number(t.resourcesCompleted)} of ${Number(t.resourcesAvailable)} finished`}
                    </p>
                  </div>
                  <div className="text-body-s sm:w-40 sm:text-right">
                    {t.bestScorePercent == null ? (
                      <span className="text-ink-3">No assessment yet</span>
                    ) : (
                      <>
                        <span className="text-ink-3">Best score </span>
                        <Mastery value={Number(t.bestScorePercent)} />
                      </>
                    )}
                  </div>
                  <NextLink
                    href={`/learn/library?grade=${Number(p.grade)}&subject=${p.subjectCode}&topic=${t.subStrandId}`}
                    className="text-body-s text-crimson font-semibold hover:underline sm:w-28 sm:text-right"
                  >
                    Find resources
                  </NextLink>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
    </>
  );
}
