'use client';

import { useQueryClient } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { QUESTION_TYPES } from './questions';

type Waiting = components['schemas']['AnswerToGrade'];
type Answer = components['schemas']['AnswerToGradeDetail'];

const DETAIL = '/api/v1/admin/grading/{attemptId}/{questionId}';
const MAX_FEEDBACK = 2000;

const gradingHref = (a: { attemptId: string; questionId: string }) =>
  `/staff/grading/${a.attemptId}/${a.questionId}`;

/** Staff Console → Marking: written answers waiting for a mark, oldest first. Learners aren't named (D-032). */
export function GradingQueue() {
  const api = useApi();
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', '/api/v1/admin/grading', {
    params: { query: { page, size: 20 } },
  });
  const pagination = list.data?.meta.pagination;

  const columns: readonly Column<Waiting>[] = [
    {
      key: 'question',
      header: 'Answer to',
      cell: (a) => (
        <div className="flex max-w-xl flex-col">
          <NextLink
            href={gradingHref(a)}
            className="text-crimson line-clamp-2 font-semibold hover:underline"
          >
            {a.question}
          </NextLink>
          <span className="text-body-s text-ink-3">{a.assessment}</span>
        </div>
      ),
    },
    {
      key: 'marks',
      header: 'Marks',
      cell: (a) => Number(a.marks),
    },
    { key: 'attempt', header: 'Attempt', cell: (a) => a.attemptReference },
    {
      key: 'submitted',
      header: 'Handed in',
      cell: (a) => <span className="whitespace-nowrap">{formatDateTime(a.submittedAt)}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Marking"
        description="Written answers waiting for a mark, oldest first. Learners aren't named, so marking stays fair. An attempt's score is released once all its answers are marked."
      />
      <DataTable
        caption="Answers waiting for a mark"
        captionHidden
        columns={columns}
        rows={list.data?.data}
        rowKey={(a) => `${a.attemptId}/${a.questionId}`}
        loading={list.isPending}
        error={list.isError ? list.error : undefined}
        onRetry={() => void list.refetch()}
        empty={
          <EmptyState title="Nothing to mark">Every written answer has been marked.</EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="answers"
            />
          ) : null
        }
      />
    </>
  );
}

/** One answer: the question, its grading guide, the learner's answer, and the mark and feedback to give. */
export function GradeAnswer({ attemptId, questionId }: { attemptId: string; questionId: string }) {
  const api = useApi();
  const answer = api.query.useQuery('get', DETAIL, { params: { path: { attemptId, questionId } } });

  const crumbs = (
    <Breadcrumbs
      className="mb-3"
      items={[{ label: 'Marking', href: '/staff/grading' }, { label: 'Answer' }]}
    />
  );
  if (answer.isPending) return <Skeleton className="h-96 w-full" />;
  if (answer.isError)
    return (
      <>
        {crumbs}
        <ErrorState error={answer.error} onRetry={() => void answer.refetch()} />
      </>
    );
  const a = answer.data;
  return (
    <>
      {crumbs}
      <PageHeader
        title={a.assessment}
        description={`${a.attemptReference} · ${QUESTION_TYPES[a.type].label} · ${
          Number(a.marks) === 1 ? '1 mark' : `${Number(a.marks)} marks`
        }`}
      />
      <div className="grid max-w-6xl gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Question" />
            <CardBody className="flex flex-col gap-3">
              <p className="text-body text-ink whitespace-pre-line">{a.stem}</p>
              {a.key.acceptedAnswers.length > 0 ? (
                <p className="text-body-s text-ink-2">
                  Accepted answers: {a.key.acceptedAnswers.join('; ')}
                </p>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="The learner's answer" />
            <CardBody>
              {a.response?.text?.trim() ? (
                <p className="text-body text-ink border-line border-l-2 pl-3 whitespace-pre-line">
                  {a.response.text}
                </p>
              ) : (
                <p className="text-body-s text-ink-3 italic">No answer was given.</p>
              )}
            </CardBody>
          </Card>
        </div>
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Grading guide" />
            <CardBody className="text-body-s text-ink-2 flex flex-col gap-3">
              <p className="whitespace-pre-line">
                {a.gradingGuide ?? 'The author gave no grading guide. Mark against the question.'}
              </p>
              {a.explanation ? (
                <p className="whitespace-pre-line">
                  <span className="text-ink font-semibold">Explanation for learners: </span>
                  {a.explanation}
                </p>
              ) : null}
            </CardBody>
          </Card>
          <MarkForm key={`${a.score}-${a.feedback}`} answer={a} />
        </div>
      </div>
    </>
  );
}

function MarkForm({ answer: a }: { answer: Answer }) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const marks = Number(a.marks);
  const [score, setScore] = useState(a.score == null ? '' : String(Number(a.score)));
  const [feedback, setFeedback] = useState(a.feedback ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const path = { attemptId: a.attemptId, questionId: a.questionId };

  function check(): number | null {
    const n = Number(score);
    if (
      score.trim() === '' ||
      Number.isNaN(n) ||
      n < 0 ||
      n > marks ||
      n * 2 !== Math.floor(n * 2)
    ) {
      setError(`Give from 0 to ${marks} marks, in half marks.`);
      return null;
    }
    return n;
  }

  async function save() {
    const n = check();
    if (n == null) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.PUT(DETAIL, {
        params: { path },
        body: { score: n, feedback: feedback.trim() || null },
      });
      queryClient.setQueryData(
        api.query.queryOptions('get', DETAIL, { params: { path } }).queryKey,
        data
      );
      // Straight on to the next answer waiting, if there is one.
      const { data: next } = await api.fetch.GET('/api/v1/admin/grading', {
        params: { query: { page: 1, size: 2 } },
      });
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', '/api/v1/admin/grading').queryKey.slice(0, 2),
      });
      const following = next?.data.find(
        (w) => w.attemptId !== a.attemptId || w.questionId !== a.questionId
      );
      toast.success(a.graded ? 'Mark changed.' : 'Marked.');
      router.push(following ? gradingHref(following) : '/staff/grading');
    } catch (e) {
      if (isApiError(e) && e.isValidation) setError(Object.values(e.fieldErrors).flat().join(' '));
      else toast.error(userMessage(e));
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title={a.graded ? 'Change the mark' : 'Mark'}
        action={
          a.graded && a.score != null ? (
            <Badge tone="success">
              Marked {Number(a.score)}/{marks}
            </Badge>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        {a.graded ? (
          <Alert tone="info" title="Already marked">
            Changing the mark updates the learner&apos;s score.
          </Alert>
        ) : null}
        <Field
          label="Marks"
          hint={`0 to ${marks}, in half marks`}
          error={error}
          required
          className="w-40"
        >
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            max={marks}
            step={0.5}
            value={score}
            onChange={(e) => {
              setScore(e.target.value);
              setError(null);
            }}
          />
        </Field>
        <Field
          label="Feedback"
          optionalText="optional"
          hint="The learner sees it with their result, once answers are released."
        >
          <Textarea
            rows={4}
            maxLength={MAX_FEEDBACK}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
        </Field>
        <div>
          <Button loading={busy} onClick={() => void save()}>
            {a.graded ? 'Save the new mark' : 'Save mark and go to the next'}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
