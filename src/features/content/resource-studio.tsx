'use client';

import { useQueryClient } from '@tanstack/react-query';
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
import { Breadcrumbs } from '@/components/ui/navigation';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { HistoryButton } from '@/features/audit/history';
import { TakeDownButton } from '@/features/safeguarding/staff-actions';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { usePermission, useSession } from '@/lib/session/session-provider';
import {
  RESOURCE_TYPES,
  STATUS,
  isEditable,
  studioHref,
  studioPath,
  workingVersion,
  type Resource,
  type StudioMode,
} from './content';
import { Conversation, VersionsList } from './shared';
import { AssessmentLinkCard } from '@/features/assessments/assessment-builder';
import { ContentCard } from './studio-content';
import { authorsLabel, TeamCard, useLeads } from './team';
import { ClassificationCard, DetailsCard, ExamCard, PublishingCard } from './studio-sections';

const DETAIL = '/api/v1/admin/resources/{id}' as const;

/** Keeps the resource on screen in step with each answer from the API. */
export function useResourceStore(mode: StudioMode, id: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return (data: Resource | undefined) => {
    if (!data) return;
    const params = { params: { path: { id } } };
    queryClient.setQueryData(
      api.query.queryOptions('get', studioPath(mode, DETAIL), params).queryKey,
      data
    );
    // Each change also adds to the contribution history.
    void queryClient.invalidateQueries({
      queryKey: api.query.queryOptions('get', studioPath(mode, `${DETAIL}/contributions`), params)
        .queryKey,
    });
  };
}

/** The content studio for one resource: write it, classify it, add its file, send it for review, publish it. */
export function ResourceStudio({ mode, id }: { mode: StudioMode; id: string }) {
  const api = useApi();
  const resource = api.query.useQuery('get', studioPath(mode, DETAIL), {
    params: { path: { id } },
  });
  const store = useResourceStore(mode, id);
  const mayTakeDown = usePermission('content.takedown');

  if (resource.isPending) return <Skeleton className="h-96 w-full" />;
  if (resource.isError)
    return <ErrorState error={resource.error} onRetry={() => void resource.refetch()} />;
  const r = resource.data;
  const editable = isEditable(r.status);
  const working = workingVersion(r);

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: mode === 'staff' ? 'Content' : 'My resources', href: studioHref(mode) },
          { label: r.title },
        ]}
      />
      <PageHeader
        title={r.title}
        description={`${r.reference} · ${RESOURCE_TYPES[r.type].label} · version ${Number(working.number)}${
          r.publishedVersion != null && Number(r.publishedVersion) !== Number(working.number)
            ? ` (version ${Number(r.publishedVersion)} is live)`
            : ''
        }`}
        actions={
          <div className="flex flex-wrap gap-2">
            <StudioActions mode={mode} resource={r} onSaved={store} />
            {mode === 'staff' ? <HistoryButton kind="resource" id={r.id} name={r.title} /> : null}
            {mode === 'staff' && mayTakeDown && r.publishedVersion != null ? (
              <TakeDownButton resourceId={r.id} onDone={() => resource.refetch()} />
            ) : null}
          </div>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusPill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusPill>
        {r.featuredAt ? <Badge tone="gold">Featured</Badge> : null}
        {mode === 'staff' || r.coAuthors.length > 0 ? (
          <span className="text-body-s text-ink-3">By {authorsLabel(r)}</span>
        ) : null}
      </div>
      {!editable && r.status !== 'Archived' ? (
        <Alert tone="info" title="This version can't be changed now" className="mb-5 max-w-5xl">
          {r.status === 'Published'
            ? 'It is live. To change it, start a new version: the live one stays up until the new one is reviewed and published.'
            : 'It is with the reviewers or waiting to be published. You can still take part in the conversation below.'}
        </Alert>
      ) : null}
      <div className="flex max-w-5xl flex-col gap-5">
        <DetailsCard mode={mode} resource={r} editable={editable} onSaved={store} />
        {r.assessmentId ? (
          <AssessmentLinkCard mode={mode} assessmentId={r.assessmentId} />
        ) : (
          <ContentCard mode={mode} resource={r} editable={editable} onSaved={store} />
        )}
        <ClassificationCard mode={mode} resource={r} editable={editable} onSaved={store} />
        {(r.type === 'PastPaper' || r.type === 'Exam') && !r.assessmentId ? (
          <ExamCard mode={mode} resource={r} editable={editable} onSaved={store} />
        ) : null}
        {mode === 'staff' ? <PublishingCard resource={r} onSaved={store} /> : null}
        <TeamCard mode={mode} resource={r} onSaved={store} />
        <ReviewCard mode={mode} resource={r} onSaved={store} />
      </div>
    </>
  );
}

function StudioActions({
  mode,
  resource: r,
  onSaved,
}: {
  mode: StudioMode;
  resource: Resource;
  onSaved: (r: Resource | undefined) => void;
}) {
  const api = useApi();
  const [dialog, setDialog] = useState<'submit' | 'publish' | 'withdraw' | null>(null);
  const [busy, setBusy] = useState(false);
  const path = { params: { path: { id: r.id } } };
  const { session } = useSession();
  const leads = useLeads(mode, r);

  async function run(work: () => Promise<{ data?: Resource }>, done: string) {
    setBusy(true);
    try {
      onSaved((await work()).data);
      toast.success(done);
      setDialog(null);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  // Co-authors edit the draft; these steps are for the lead author or content staff.
  if (!leads) return null;

  const canWithdraw = r.status !== 'Archived' && (mode === 'staff' || r.publishedVersion == null);
  return (
    <div className="flex flex-wrap gap-2">
      {isEditable(r.status) && r.author.id === session?.user.id ? (
        <Button onClick={() => setDialog('submit')}>Send for review</Button>
      ) : null}
      {r.status === 'Published' ? (
        <Button
          variant="secondary"
          loading={busy && dialog === null}
          onClick={() =>
            void run(
              () => api.fetch.POST(studioPath(mode, '/api/v1/admin/resources/{id}/versions'), path),
              'New version started.'
            )
          }
        >
          Start a new version
        </Button>
      ) : null}
      {mode === 'staff' && (r.status === 'Approved' || r.status === 'Scheduled') ? (
        <Button onClick={() => setDialog('publish')}>Publish</Button>
      ) : null}
      {canWithdraw ? (
        <Button variant="tertiary" onClick={() => setDialog('withdraw')}>
          Withdraw
        </Button>
      ) : null}

      <SubmitDialog
        open={dialog === 'submit'}
        busy={busy}
        onClose={() => setDialog(null)}
        onSubmit={(changeNote) =>
          void run(
            () =>
              api.fetch.POST(studioPath(mode, '/api/v1/admin/resources/{id}/submit'), {
                ...path,
                body: { changeNote: changeNote || null },
              }),
            'Sent for review.'
          )
        }
      />
      {mode === 'staff' ? (
        <PublishDialog
          resource={r}
          open={dialog === 'publish'}
          busy={busy}
          onClose={() => setDialog(null)}
          onPublish={(publishAt) =>
            void run(
              () =>
                api.fetch.POST('/api/v1/admin/resources/{id}/publish', {
                  ...path,
                  body: { publishAt },
                }),
              publishAt ? 'Scheduled.' : 'Published.'
            )
          }
          onUnschedule={() =>
            void run(
              () => api.fetch.POST('/api/v1/admin/resources/{id}/unschedule', path),
              'Taken off the schedule.'
            )
          }
        />
      ) : null}
      <Dialog open={dialog === 'withdraw'} onOpenChange={(o) => !o && !busy && setDialog(null)}>
        <DialogContent
          title={`Withdraw "${r.title}"?`}
          description={
            r.publishedVersion != null
              ? "Learners will no longer find it. It is kept, with its history, and can't be changed afterwards."
              : "It is kept, with its history, but can't be changed or sent for review afterwards."
          }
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
                onClick={() =>
                  void run(
                    () =>
                      api.fetch.POST(
                        studioPath(mode, '/api/v1/admin/resources/{id}/archive'),
                        path
                      ),
                    'Withdrawn.'
                  )
                }
              >
                Withdraw
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}

function SubmitDialog({
  open,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (changeNote: string) => void;
}) {
  const [note, setNote] = useState('');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        title="Send for review"
        description="A reviewer checks it against the curriculum, for accuracy, language, rights and safety. You can't change it while it's in review."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => onSubmit(note.trim())}>
              Send for review
            </Button>
          </>
        }
      >
        <Field
          label="What's in this version"
          optionalText="optional"
          hint="e.g. Added worked examples, as the reviewer asked."
        >
          <Textarea
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

function PublishDialog({
  resource: r,
  open,
  busy,
  onClose,
  onPublish,
  onUnschedule,
}: {
  resource: Resource;
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onPublish: (publishAt: string | null) => void;
  onUnschedule: () => void;
}) {
  const [when, setWhen] = useState('');
  const scheduledFor = workingVersion(r).scheduledFor;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        title="Publish"
        description={
          scheduledFor
            ? `Scheduled for ${formatDateTime(scheduledFor)}. Publish now, choose another time, or take it off the schedule.`
            : 'Publish it now, or choose a time and it will be published then.'
        }
        footer={
          <>
            {scheduledFor ? (
              <Button variant="tertiary" disabled={busy} onClick={onUnschedule}>
                Take off the schedule
              </Button>
            ) : null}
            <Button
              variant="secondary"
              disabled={busy || !when}
              onClick={() => onPublish(new Date(when).toISOString())}
            >
              Schedule
            </Button>
            <Button loading={busy} onClick={() => onPublish(null)}>
              Publish now
            </Button>
          </>
        }
      >
        <Field
          label="Publish at"
          optionalText="optional"
          hint="Leave empty to publish now. Your local time."
        >
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

/** Versions and the review conversation: requests for changes, decisions, and replies. */
function ReviewCard({
  mode,
  resource: r,
  onSaved,
}: {
  mode: StudioMode;
  resource: Resource;
  onSaved: (r: Resource | undefined) => void;
}) {
  const api = useApi();
  return (
    <Card>
      <CardHeader title="Review" />
      <CardBody className="flex flex-col gap-5">
        <VersionsList resource={r} />
        <Conversation
          resource={r}
          send={async (body, replyTo) => {
            const result = await api.fetch.POST(
              studioPath(mode, '/api/v1/admin/resources/{id}/comments'),
              {
                params: { path: { id: r.id } },
                body: { body, replyTo },
              }
            );
            onSaved(result.data);
            return result;
          }}
        />
      </CardBody>
    </Card>
  );
}
