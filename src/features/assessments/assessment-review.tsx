'use client';

import { CheckCircle2 } from 'lucide-react';
import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { ErrorState } from '@/components/ui/states';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { ANSWER_RELEASE, ASSESSMENT_KINDS, type AssessmentVersionView } from './assessments';
import { QUESTION_TYPES } from './questions';

type Content = components['schemas']['QuestionContentView'];

/**
 * Content review: the assessment exactly as it was frozen when this version of the resource was sent for review,
 * every question with its answer key, so reviewers check what learners will take.
 */
export function FrozenAssessment({ resourceId, version }: { resourceId: string; version: number }) {
  const api = useApi();
  const frozen = api.query.useQuery('get', '/api/v1/admin/content-review/{id}/assessment', {
    params: { path: { id: resourceId }, query: { version } },
  });
  if (frozen.isPending) return <Skeleton className="h-96 w-full" />;
  if (frozen.isError)
    return <ErrorState error={frozen.error} onRetry={() => void frozen.refetch()} />;
  return <AssessmentVersion view={frozen.data} />;
}

export function AssessmentVersion({ view: v }: { view: AssessmentVersionView }) {
  const s = v.settings;
  const facts: [string, string][] = [
    ['Kind', ASSESSMENT_KINDS[v.kind].label],
    ['Questions', `${v.questions.length}, ${Number(v.totalMarks)} marks`],
    ['Time limit', s.timeLimitMinutes == null ? 'None' : `${Number(s.timeLimitMinutes)} minutes`],
    ['Attempts', s.maxAttempts == null ? 'As many as they like' : String(Number(s.maxAttempts))],
    ['Opens', s.opensAt ? formatDateTime(s.opensAt) : 'When published'],
    ['Closes', s.closesAt ? formatDateTime(s.closesAt) : 'Stays open'],
    ['Answers shown', ANSWER_RELEASE[s.answerRelease].label],
    [
      'Shuffled',
      [s.shuffleQuestions ? 'questions' : null, s.shuffleOptions ? 'options' : null]
        .filter(Boolean)
        .join(' and ') || 'Nothing',
    ],
  ];
  return (
    <Card>
      <CardHeader
        title="Online assessment"
        description={`Version ${Number(v.number)}, frozen when it was sent for review. Learners take exactly this.`}
      />
      <CardBody className="flex flex-col gap-5">
        <dl className="text-body-s grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {facts.map(([k, val]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-ink-3">{k}</dt>
              <dd className="text-ink text-right">{val}</dd>
            </div>
          ))}
        </dl>
        {v.instructions ? (
          <div className="text-body-s bg-parchment-2 rounded-lg p-3">
            <p className="text-ink font-semibold">Instructions</p>
            <p className="text-ink-2 whitespace-pre-line">{v.instructions}</p>
          </div>
        ) : null}
        <ol className="flex flex-col gap-4" aria-label="Questions with their answers">
          {v.questions.map((q, i) => (
            <li key={q.questionId} className="border-line flex flex-col gap-2 border-t pt-4">
              <p className="text-body-s text-ink-3">
                Question {i + 1} · {q.reference} (version {Number(q.content.version)}) ·{' '}
                {QUESTION_TYPES[q.content.type].label} ·{' '}
                {Number(q.marks) === 1 ? '1 mark' : `${Number(q.marks)} marks`}
              </p>
              <p className="text-body text-ink whitespace-pre-line">{q.content.stem}</p>
              <Key content={q.content} />
              {q.content.explanation ? (
                <p className="text-body-s text-ink-2 whitespace-pre-line">
                  <span className="font-semibold">Explanation: </span>
                  {q.content.explanation}
                </p>
              ) : null}
              {q.content.gradingGuide ? (
                <p className="text-body-s text-ink-2 whitespace-pre-line">
                  <span className="font-semibold">Grading guide: </span>
                  {q.content.gradingGuide}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

function Key({ content: c }: { content: Content }) {
  const k = c.key;
  const right = <CheckCircle2 aria-label="right answer" className="text-success size-4 shrink-0" />;
  switch (c.type) {
    case 'MultipleChoice':
    case 'MultipleSelect':
      return (
        <ul className="text-body-s flex flex-col gap-1">
          {k.options.map((o) => (
            <li
              key={o.id}
              className={
                o.correct
                  ? 'text-ink flex items-center gap-2 font-semibold'
                  : 'text-ink-2 flex items-center gap-2 pl-6'
              }
            >
              {o.correct ? right : null}
              {o.text}
            </li>
          ))}
        </ul>
      );
    case 'TrueFalse':
      return (
        <p className="text-body-s text-ink font-semibold">
          Right answer: {k.trueAnswer ? 'True' : 'False'}
        </p>
      );
    case 'ShortAnswer':
      return (
        <p className="text-body-s text-ink">
          {k.acceptedAnswers.length > 0
            ? `Accepted answers: ${k.acceptedAnswers.join('; ')}`
            : 'Marked by a person (no accepted answers).'}
        </p>
      );
    case 'LongAnswer':
      return <p className="text-body-s text-ink-2">Marked by a person, using the grading guide.</p>;
    case 'Matching':
      return (
        <ul className="text-body-s text-ink list-disc pl-5">
          {k.pairs.map((p) => (
            <li key={p.id}>
              {p.prompt} → {p.answer}
            </li>
          ))}
        </ul>
      );
    case 'Ordering':
      return (
        <ol className="text-body-s text-ink list-decimal pl-5">
          {k.order.map((o) => (
            <li key={o.id}>{o.text}</li>
          ))}
        </ol>
      );
  }
}
