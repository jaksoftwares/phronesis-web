'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Alert, Badge, Card, CardBody, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { ReportConcern } from '@/features/safeguarding/report-concern';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';

type Question = components['schemas']['ClassQuestionView'];
type Answer = components['schemas']['ClassAnswerView'];
type Hidden = components['schemas']['ClassQaHidden'];
export type QuestionsArea = 'learn' | 'family' | 'teach' | 'staff';

const BOARD = '/api/v1/classes/{id}/questions';
const MAX_BODY = 2000;

const CLASSES: Record<QuestionsArea, { label: string; href: string }> = {
  learn: { label: 'My schedule', href: '/learn/classes/bookings' },
  family: { label: 'Booked classes', href: '/family/classes/bookings' },
  teach: { label: 'My classes', href: '/teach/classes' },
  staff: { label: 'Classes', href: '/staff/classes' },
};

/** Where a class's questions open in each part of the app. */
export const questionsHref = (area: QuestionsArea, classId: string) =>
  `/${area}/classes/${classId}/questions`;

/**
 * A class's questions and answers. What a person can do comes from their place in the class, as the API reports it:
 * learners and guardians ask, the teacher answers, and staff answer and hide or show posts.
 */
export function ClassQuestions({ id, area }: { id: string; area: QuestionsArea }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const options = { params: { path: { id } } };
  const board = api.query.useQuery('get', BOARD, options);
  const [waitingOnly, setWaitingOnly] = useState(false);

  if (board.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;
  if (board.isError) {
    const member = area === 'learn' || area === 'family';
    return member && isApiError(board.error) && board.error.status === 404 ? (
      <>
        <PageHeader title="Class questions" />
        <EmptyState title="You aren’t in this class">
          Questions open once a place in the class is confirmed.{' '}
          <TextLink href={`/${area}/classes`}>Find a class</TextLink>
        </EmptyState>
      </>
    ) : (
      <ErrorState error={board.error} onRetry={() => void board.refetch()} />
    );
  }

  const { classTitle, myRole, questions } = board.data;
  const asks = myRole === 'Learner' || myRole === 'Guardian';
  const waiting = questions.filter((q) => !q.answeredAt && !q.hidden).length;
  const shown = waitingOnly ? questions.filter((q) => !q.answeredAt && !q.hidden) : questions;
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: api.query.queryOptions('get', BOARD, options).queryKey,
    });

  return (
    <>
      <PageHeader
        breadcrumbs={
          <Breadcrumbs items={[CLASSES[area], { label: classTitle }, { label: 'Questions' }]} />
        }
        title={`Questions: ${classTitle}`}
        description={
          asks
            ? 'Ask the teacher about this class. Everyone in the class can learn from the answer.'
            : 'Questions from learners and guardians. Your answers are seen by everyone in the class.'
        }
      />
      <div className="flex max-w-3xl flex-col gap-6">
        {asks ? (
          <Card>
            <CardBody>
              <PostForm
                label="Your question"
                hint="The teacher, everyone in the class and Phronesis staff can see it, with your name. Leave out phone numbers and other private details."
                submitLabel="Ask"
                done="Question sent. The teacher is being told."
                send={async (body) => {
                  await api.fetch.POST(BOARD, { ...options, body: { body } });
                  await refresh();
                }}
              />
            </CardBody>
          </Card>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-body text-ink">
              {waiting === 0
                ? 'No questions are waiting for an answer.'
                : waiting === 1
                  ? '1 question is waiting for an answer.'
                  : `${waiting} questions are waiting for an answer.`}
            </p>
            <Checkbox
              label="Waiting only"
              checked={waitingOnly}
              onCheckedChange={(on) => setWaitingOnly(on === true)}
            />
          </div>
        )}
        {shown.length === 0 ? (
          <EmptyState title={waitingOnly ? 'Nothing is waiting' : 'No questions yet'}>
            {asks ? 'Be the first to ask.' : undefined}
          </EmptyState>
        ) : (
          <ol aria-label="Questions" className="flex flex-col gap-4">
            {shown.map((q) => (
              <QuestionItem
                key={q.id}
                question={q}
                classId={id}
                answers={!asks}
                moderates={myRole === 'Staff'}
                onChanged={refresh}
              />
            ))}
          </ol>
        )}
      </div>
    </>
  );
}

function QuestionItem({
  question: q,
  classId,
  answers,
  moderates,
  onChanged,
}: {
  question: Question;
  classId: string;
  /** The viewer may answer: the class's teacher, or staff. */
  answers: boolean;
  moderates: boolean;
  onChanged: () => Promise<void>;
}) {
  const api = useApi();
  const [answering, setAnswering] = useState(false);

  return (
    <li className="border-line bg-paper flex flex-col gap-4 rounded-lg border px-5 py-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body text-ink font-semibold">
            {q.mine ? 'You' : q.askedBy.name}
          </span>
          {q.askedAs === 'Guardian' ? <Badge>Guardian</Badge> : null}
          {q.answeredAt || q.hidden ? null : <Badge tone="warning">Waiting for an answer</Badge>}
          <span className="text-caption text-ink-2">{formatDateTime(q.askedAt)}</span>
        </div>
        <p className="text-body text-ink break-words whitespace-pre-line">{q.body}</p>
        {q.hidden ? <HiddenNote hidden={q.hidden} what="question" /> : null}
      </div>
      {q.answers.length > 0 ? (
        <ol
          aria-label={`Answers to ${q.mine ? 'your question' : q.askedBy.name}`}
          className="border-line flex flex-col gap-4 border-l-2 pl-4"
        >
          {q.answers.map((a) => (
            <AnswerItem
              key={a.id}
              answer={a}
              questionId={q.id}
              moderates={moderates}
              onChanged={onChanged}
            />
          ))}
        </ol>
      ) : null}
      {answering ? (
        <PostForm
          label="Your answer"
          hint="Everyone in the class sees it."
          submitLabel="Send answer"
          done="Answer sent."
          onCancel={() => setAnswering(false)}
          send={async (body) => {
            await api.fetch.POST(`${BOARD}/{questionId}/answers`, {
              params: { path: { id: classId, questionId: q.id } },
              body: { body },
            });
            await onChanged();
            setAnswering(false);
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2 empty:hidden">
          {answers && !q.hidden ? (
            <Button
              size="sm"
              variant={q.answeredAt ? 'neutral' : 'primary'}
              onClick={() => setAnswering(true)}
              aria-label={`${q.answeredAt ? 'Add another answer to' : 'Answer'} ${q.askedBy.name}`}
            >
              {q.answeredAt ? 'Add another answer' : 'Answer'}
            </Button>
          ) : null}
          {q.mine || moderates ? null : (
            <ReportConcern
              subject="ClassQuestion"
              subjectId={q.id}
              about={`the question from ${q.askedBy.name}`}
            />
          )}
          {moderates ? (
            <Moderate
              hidden={q.hidden}
              what="question"
              by={q.askedBy.name}
              act={(body) =>
                api.fetch.POST('/api/v1/admin/class-questions/{questionId}/moderation', {
                  params: { path: { questionId: q.id } },
                  body,
                })
              }
              onChanged={onChanged}
            />
          ) : null}
        </div>
      )}
    </li>
  );
}

function AnswerItem({
  answer: a,
  questionId,
  moderates,
  onChanged,
}: {
  answer: Answer;
  questionId: string;
  moderates: boolean;
  onChanged: () => Promise<void>;
}) {
  const api = useApi();
  const { session } = useSession();
  const canReport = !moderates && a.author.id !== session?.user.id;
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body text-ink font-semibold">{a.author.name}</span>
        <Badge tone="brand">{a.byStaff ? 'Phronesis staff' : 'Teacher'}</Badge>
        <span className="text-caption text-ink-2">{formatDateTime(a.createdAt)}</span>
      </div>
      <p className="text-body text-ink break-words whitespace-pre-line">{a.body}</p>
      {a.hidden ? <HiddenNote hidden={a.hidden} what="answer" /> : null}
      {canReport ? (
        <div>
          <ReportConcern
            subject="ClassAnswer"
            subjectId={a.id}
            about={`the answer from ${a.author.name}`}
          />
        </div>
      ) : null}
      {moderates ? (
        <div>
          <Moderate
            hidden={a.hidden}
            what="answer"
            by={a.author.name}
            act={(body) =>
              api.fetch.POST(
                '/api/v1/admin/class-questions/{questionId}/answers/{answerId}/moderation',
                { params: { path: { questionId, answerId: a.id } }, body }
              )
            }
            onChanged={onChanged}
          />
        </div>
      ) : null}
    </li>
  );
}

function HiddenNote({ hidden, what }: { hidden: Hidden; what: 'question' | 'answer' }) {
  return (
    <Alert
      tone="warning"
      title={`Hidden from the class ${formatDateTime(hidden.at)}${what === 'question' ? ', with its answers' : ''}`}
    >
      {hidden.reason}
    </Alert>
  );
}

/** Staff hide a post, giving a reason only staff see, or show it again. */
function Moderate({
  hidden,
  what,
  by,
  act,
  onChanged,
}: {
  hidden: Hidden | null;
  what: 'question' | 'answer';
  by: string;
  act: (body: components['schemas']['ModerateClassPostRequest']) => Promise<unknown>;
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action: 'Hide' | 'Show') {
    setBusy(true);
    try {
      await act({ action, reason: action === 'Hide' ? reason.trim() : null });
      toast.success(action === 'Hide' ? 'Hidden from the class.' : 'The class can see it again.');
      setOpen(false);
      setReason('');
      await onChanged();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (hidden)
    return (
      <Button
        size="sm"
        variant="neutral"
        loading={busy}
        onClick={() => void run('Show')}
        aria-label={`Show ${what} by ${by} again`}
      >
        Show again
      </Button>
    );

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button
        size="sm"
        variant="tertiary"
        onClick={() => setOpen(true)}
        aria-label={`Hide ${what} by ${by}`}
      >
        {`Hide ${what}`}
      </Button>
      <DialogContent
        title={`Hide this ${what}?`}
        description={
          what === 'question'
            ? 'The class no longer sees it or its answers. It stays on record for staff.'
            : 'The class no longer sees it. It stays on record for staff.'
        }
        footer={
          <>
            <Button variant="neutral" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={busy}
              disabled={!reason.trim()}
              onClick={() => void run('Hide')}
            >
              {`Hide ${what}`}
            </Button>
          </>
        }
      >
        <Field label="Why is it being hidden?" hint="Only staff see this." required>
          <Textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

/** One text box. It clears only once sending succeeds, so nothing typed is lost. */
function PostForm({
  label,
  hint,
  submitLabel,
  done,
  send,
  onCancel,
}: {
  label: string;
  hint: string;
  submitLabel: string;
  done: string;
  send: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await send(body.trim());
      setBody('');
      toast.success(done);
    } catch (e) {
      setError((isApiError(e) ? e.fieldErrors.body?.[0] : undefined) ?? userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)} noValidate>
      <Field label={label} hint={hint} required error={error ?? undefined}>
        <Textarea
          rows={4}
          maxLength={MAX_BODY}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} disabled={!body.trim()}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="neutral" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
