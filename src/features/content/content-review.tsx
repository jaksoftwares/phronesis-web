'use client';

import { useQueryClient } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioGroup, Switch } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { HistoryButton } from '@/features/audit/history';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import {
  EXAM_KINDS,
  LICENCES,
  RESOURCE_TYPES,
  STATUS,
  isVideoType,
  minutesLabel,
  sizeLabel,
  workingVersion,
  type Resource,
} from './content';
import { authorsLabel } from './team';
import { FrozenAssessment } from '@/features/assessments/assessment-review';
import { Conversation, FileView, VersionsList } from './shared';

type QueueItem = components['schemas']['ReviewQueueItem'];
type Check = components['schemas']['ContentCheck'];

const DETAIL = '/api/v1/admin/content-review/{id}' as const;

/** What a reviewer confirms before approving (the API refuses approval until all five are ticked). */
export const CHECKS: readonly { value: Check; label: string; hint: string }[] = [
  {
    value: 'CurriculumFit',
    label: 'Fits the curriculum',
    hint: 'It matches the grades, subjects, sub-strands and learning outcomes it is classified under.',
  },
  { value: 'Accuracy', label: 'Accurate', hint: 'Facts, working and answers are correct.' },
  { value: 'Language', label: 'Clear language', hint: "Right for the learners' age and level." },
  {
    value: 'Rights',
    label: 'Rights in order',
    hint: 'The licence is right and nothing is used without permission.',
  },
  {
    value: 'Safeguarding',
    label: 'Safe for children',
    hint: 'Nothing unsafe, harmful or inappropriate.',
  },
];

/** Staff Console → Content review: resources waiting for a reviewer, oldest first, then those in review. */
export function ContentReviewQueue() {
  const api = useApi();
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', '/api/v1/admin/content-review', {
    params: { query: { mine: mine || undefined, page, size: 20 } },
  });
  const pagination = list.data?.meta.pagination;

  const columns: readonly Column<QueueItem>[] = [
    {
      key: 'resource',
      header: 'Resource',
      cell: (r) => (
        <div className="flex flex-col">
          <NextLink
            href={`/staff/content-review/${r.id}`}
            className="text-crimson font-semibold hover:underline"
          >
            {r.title}
          </NextLink>
          <span className="text-body-s text-ink-3">
            {r.reference} · {RESOURCE_TYPES[r.type].label} · version {Number(r.version)}
          </span>
        </div>
      ),
    },
    { key: 'author', header: 'Author', cell: (r) => r.author.name },
    {
      key: 'grades',
      header: 'Grades',
      cell: (r) => (r.grades.length ? r.grades.map((g) => `Grade ${Number(g)}`).join(', ') : '–'),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => <StatusPill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusPill>,
    },
    { key: 'sent', header: 'Sent', cell: (r) => formatDate(r.submittedAt) },
    {
      key: 'reviewer',
      header: 'Reviewer',
      cell: (r) => r.reviewer?.name ?? <span className="text-ink-3">Not taken</span>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Content review"
        description="Check each resource against the curriculum, for accuracy, language, rights and safety, then decide. You can't review your own."
      />
      <div className="mb-5 flex justify-end">
        <Switch
          label="Only mine"
          checked={mine}
          onCheckedChange={(checked) => {
            setMine(checked);
            setPage(1);
          }}
        />
      </div>
      <DataTable
        caption="Resources to review"
        captionHidden
        columns={columns}
        rows={list.data?.data}
        rowKey={(r) => r.id}
        loading={list.isPending}
        error={list.isError ? list.error : undefined}
        onRetry={() => void list.refetch()}
        empty={
          <EmptyState title="Nothing to review">
            {mine ? 'You have no reviews in progress.' : 'No resources are waiting for review.'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="resources"
            />
          ) : null
        }
      />
    </>
  );
}

type Decision = 'changes' | 'approve' | 'reject';

/** Staff Console → Content review → one resource: see it, work through the checklist, discuss, decide. */
export function ContentReview({ id }: { id: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const params = { params: { path: { id } } };
  const resource = api.query.useQuery('get', DETAIL, params);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [viewing, setViewing] = useState<'Main' | 'Preview'>('Main');
  const [busy, setBusy] = useState(false);

  const store = (data: Resource | undefined) => {
    if (data)
      queryClient.setQueryData(api.query.queryOptions('get', DETAIL, params).queryKey, data);
  };

  async function act(work: () => Promise<{ data?: Resource }>, done: string) {
    setBusy(true);
    try {
      store((await work()).data);
      toast.success(done);
      setDeciding(null);
      return true;
    } catch (e) {
      toast.error(userMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (resource.isPending) return <Skeleton className="h-96 w-full" />;
  if (resource.isError)
    return <ErrorState error={resource.error} onRetry={() => void resource.refetch()} />;
  const r = resource.data;
  const working = workingVersion(r);
  const mine = working.reviewer?.id === session?.user.id;
  const own = [r.author, ...r.coAuthors].some((a) => a.id === session?.user.id);
  const inReview = r.status === 'InReview';
  const checks = new Set(working.checks);
  const allChecked = CHECKS.every((c) => checks.has(c.value));

  const setCheck = (value: Check, on: boolean) => {
    const next = on ? [...checks, value] : [...checks].filter((c) => c !== value);
    void act(
      () =>
        api.fetch.PUT('/api/v1/admin/content-review/{id}/checks', {
          ...params,
          body: { checks: next },
        }),
      on ? 'Checked.' : 'Unchecked.'
    );
  };

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[{ label: 'Content review', href: '/staff/content-review' }, { label: r.title }]}
      />
      <PageHeader
        title={r.title}
        description={`${r.reference} · ${RESOURCE_TYPES[r.type].label} · version ${Number(working.number)} · by ${authorsLabel(r)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <HistoryButton kind="resource" id={r.id} name={r.title} />
            {r.status === 'Submitted' && !own ? (
              <Button
                loading={busy}
                onClick={() =>
                  void act(
                    () => api.fetch.POST('/api/v1/admin/content-review/{id}/start', params),
                    'You are reviewing it.'
                  )
                }
              >
                Take this review
              </Button>
            ) : inReview && mine ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setDeciding('changes')}>
                  Request changes
                </Button>
                <Button variant="tertiary" onClick={() => setDeciding('reject')}>
                  Reject
                </Button>
                <Button onClick={() => setDeciding('approve')} disabled={!allChecked}>
                  Approve
                </Button>
              </div>
            ) : null}
          </div>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusPill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusPill>
        {working.reviewer ? (
          <span className="text-body-s text-ink-3">
            Reviewer: {mine ? 'you' : working.reviewer.name}
          </span>
        ) : null}
      </div>
      {own ? (
        <Alert tone="info" title="This is your own resource" className="mb-5 max-w-5xl">
          Another reviewer must review it.
        </Alert>
      ) : inReview && !mine ? (
        <Alert
          tone="info"
          title={`${working.reviewer?.name ?? 'Another reviewer'} is reviewing this`}
          className="mb-5 max-w-5xl"
        >
          You can read it and take part in the conversation.
        </Alert>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {r.assessmentId ? (
          <FrozenAssessment resourceId={id} version={Number(working.number)} />
        ) : (
          <Card>
            <CardHeader
              title={isVideoType(r.type) ? 'Video' : 'Document'}
              action={
                isVideoType(r.type) && working.previewVideo ? (
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => setViewing(viewing === 'Main' ? 'Preview' : 'Main')}
                  >
                    {viewing === 'Main' ? 'Watch the preview clip' : 'Watch the video'}
                  </Button>
                ) : null
              }
            />
            <CardBody>
              {(
                isVideoType(r.type)
                  ? viewing === 'Main'
                    ? working.video
                    : working.previewVideo
                  : working.file
              ) ? (
                <FileView
                  viewKey={`${r.id}:${String(working.number)}:${viewing}`}
                  title={r.title}
                  load={async () =>
                    (
                      await api.fetch.GET('/api/v1/admin/content-review/{id}/file-link', {
                        params: {
                          path: { id },
                          query: {
                            version: Number(working.number),
                            video: isVideoType(r.type) ? viewing : undefined,
                          },
                        },
                      })
                    ).data
                  }
                />
              ) : (
                <p className="text-body-s text-ink-3">There is nothing to show for this version.</p>
              )}
            </CardBody>
          </Card>
        )}

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Checklist" />
            <CardBody className="flex flex-col gap-1">
              {CHECKS.map((c) => (
                <Checkbox
                  key={c.value}
                  label={c.label}
                  description={c.hint}
                  checked={checks.has(c.value)}
                  disabled={!inReview || !mine || busy}
                  onCheckedChange={(on) => setCheck(c.value, on === true)}
                />
              ))}
              {inReview && mine && !allChecked ? (
                <p className="text-body-s text-ink-3 mt-2">Confirm all five to approve.</p>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="About it" />
            <CardBody>
              <Facts resource={r} />
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="mt-5">
        <CardHeader title="History and conversation" />
        <CardBody className="flex flex-col gap-5">
          <VersionsList resource={r} />
          <Conversation
            resource={r}
            send={async (body, replyTo) => {
              const result = await api.fetch.POST('/api/v1/admin/content-review/{id}/comments', {
                ...params,
                body: { body, replyTo },
              });
              store(result.data);
              return result;
            }}
          />
        </CardBody>
      </Card>

      <DecisionDialog
        decision={deciding}
        busy={busy}
        onClose={() => setDeciding(null)}
        onRequestChanges={(message) =>
          void act(
            () =>
              api.fetch.POST('/api/v1/admin/content-review/{id}/request-changes', {
                ...params,
                body: { message },
              }),
            'Sent back to the author.'
          )
        }
        onReject={(reason) =>
          void act(
            () =>
              api.fetch.POST('/api/v1/admin/content-review/{id}/reject', {
                ...params,
                body: { reason },
              }),
            'Not approved. The author has been told.'
          )
        }
        onApprove={(note, publish, publishAt) =>
          void act(
            () =>
              api.fetch.POST('/api/v1/admin/content-review/{id}/approve', {
                ...params,
                body: { note, publish, publishAt },
              }),
            publish
              ? 'Approved and published.'
              : publishAt
                ? 'Approved and scheduled.'
                : 'Approved.'
          )
        }
      />
    </>
  );
}

/** The facts a reviewer checks against: classification, exam details, licence and the file. */
function Facts({ resource: r }: { resource: Resource }) {
  const c = r.classification;
  const working = workingVersion(r);
  const rows: [string, string][] = [
    ['Description', r.description ?? '–'],
    ['Grades', c.grades.length ? c.grades.map((g) => `Grade ${Number(g)}`).join(', ') : '–'],
    ['Subjects', c.subjects.map((s) => s.name).join(', ') || '–'],
    [
      'Sub-strands',
      c.topics.map((t) => `Grade ${Number(t.grade)} ${t.number} ${t.name}`).join('; ') || '–',
    ],
    ['Learning outcomes', c.objectives.map((o) => o.text).join('; ') || '–'],
    ['Tags', c.tags.join(', ') || '–'],
    [
      'Licence',
      `${LICENCES[r.licence.type].label}: ${r.licence.rightsHolder}${r.licence.reference ? ` (${r.licence.reference})` : ''}`,
    ],
  ];
  if (r.exam)
    rows.push([
      'Exam',
      [
        EXAM_KINDS[r.exam.kind],
        String(r.exam.year),
        r.exam.term != null ? `term ${Number(r.exam.term)}` : null,
        r.exam.paperNumber != null ? `paper ${Number(r.exam.paperNumber)}` : null,
        `${Number(r.exam.durationMinutes)} minutes`,
        `${Number(r.exam.totalMarks)} marks`,
        r.exam.source,
      ]
        .filter(Boolean)
        .join(' · '),
    ]);
  if (working.file)
    rows.push([
      'File',
      `${working.file.name}, ${Number(working.file.pages)} pages, ${sizeLabel(Number(working.file.sizeBytes))}`,
    ]);
  if (working.video?.seconds != null)
    rows.push(['Video', minutesLabel(Number(working.video.seconds))]);
  if (working.previewVideo?.seconds != null)
    rows.push(['Preview clip', minutesLabel(Number(working.previewVideo.seconds))]);

  return (
    <dl className="flex flex-col gap-3">
      {rows.map(([term, value]) => (
        <div key={term} className="flex flex-col">
          <dt className="text-body-s text-ink-3">{term}</dt>
          <dd className="text-body text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DecisionDialog({
  decision,
  busy,
  onClose,
  onRequestChanges,
  onReject,
  onApprove,
}: {
  decision: Decision | null;
  busy: boolean;
  onClose: () => void;
  onRequestChanges: (message: string) => void;
  onReject: (reason: string) => void;
  onApprove: (note: string | null, publish: boolean, publishAt: string | null) => void;
}) {
  const [text, setText] = useState('');
  const [then, setThen] = useState<'later' | 'now' | 'schedule'>('later');
  const [when, setWhen] = useState('');
  const [error, setError] = useState<string | null>(null);
  const copy = {
    changes: {
      title: 'Request changes',
      description:
        'The author is emailed your message and can change the resource, then send it again.',
      label: 'What should change',
      button: 'Send back to the author',
    },
    reject: {
      title: 'Reject this version',
      description: 'The author is emailed your reason. A version already live stays live.',
      label: 'Reason',
      button: 'Reject',
    },
    approve: {
      title: 'Approve',
      description:
        'The author is told. Publish it now, schedule it, or leave it for content staff to publish.',
      label: 'Note to the author (optional)',
      button: 'Approve',
    },
  } as const;

  function confirm() {
    if (decision !== 'approve' && !text.trim()) {
      setError(decision === 'changes' ? 'Tell the author what to change.' : 'Give the reason.');
      return;
    }

    if (decision === 'changes') onRequestChanges(text.trim());
    else if (decision === 'reject') onReject(text.trim());
    else if (then === 'schedule' && !when) setError('Choose when to publish it.');
    else
      onApprove(
        text.trim() || null,
        then === 'now',
        then === 'schedule' ? new Date(when).toISOString() : null
      );
  }

  return (
    <Dialog
      open={decision !== null}
      onOpenChange={(o) => {
        if (o || busy) return;
        setText('');
        setError(null);
        onClose();
      }}
    >
      {decision ? (
        <DialogContent
          title={copy[decision].title}
          description={copy[decision].description}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="neutral" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                variant={decision === 'reject' ? 'destructive' : 'primary'}
                loading={busy}
                onClick={confirm}
              >
                {copy[decision].button}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <Field label={copy[decision].label} error={error} required={decision !== 'approve'}>
              <Textarea
                rows={4}
                maxLength={4000}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setError(null);
                }}
              />
            </Field>
            {decision === 'approve' ? (
              <>
                <p className="text-body text-ink font-semibold">Then</p>
                <RadioGroup
                  aria-label="Then"
                  value={then}
                  onValueChange={(v) => setThen(v as typeof then)}
                  options={[
                    { value: 'later', label: 'Leave it for content staff to publish' },
                    { value: 'now', label: 'Publish it now' },
                    { value: 'schedule', label: 'Schedule it' },
                  ]}
                />
                {then === 'schedule' ? (
                  <Field label="Publish at" hint="Your local time.">
                    <Input
                      type="datetime-local"
                      value={when}
                      onChange={(e) => {
                        setWhen(e.target.value);
                        setError(null);
                      }}
                    />
                  </Field>
                ) : null}
              </>
            ) : null}
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
