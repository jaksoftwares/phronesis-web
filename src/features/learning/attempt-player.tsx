'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Timer,
  XCircle,
} from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { ATTEMPT_STATUS } from './workspace';

type Attempt = components['schemas']['AttemptView'];
export type Question = components['schemas']['AttemptQuestionView'];
export type Response = components['schemas']['QuestionResponse'];
type Library = components['schemas']['LibraryAssessment'];

const KIND_LABEL: Record<Library['kind'], string> = {
  TopicalExercise: 'Topical exercise',
  TimedTest: 'Timed test',
  MockExam: 'Mock exam',
};

const DETAIL = '/api/v1/me/attempts/{id}';

// ---------------------------------------------------------------- the panel on a library resource

/** On an assessment's library page: what it involves, the learner's attempts, and Start or Resume. */
export function AssessmentPanel({
  resourceId,
  assessment,
}: {
  resourceId: string;
  assessment: Library;
}) {
  const api = useApi();
  const router = useRouter();
  const attempts = api.query.useQuery('get', '/api/v1/library/resources/{id}/attempts', {
    params: { path: { id: resourceId } },
  });
  const [starting, setStarting] = useState(false);
  const list = attempts.data ?? [];
  const open = list.find((a) => a.status === 'InProgress');
  const max = assessment.maxAttempts == null ? null : Number(assessment.maxAttempts);
  const left = max == null ? null : Math.max(max - list.length, 0);
  const [now] = useState(() => Date.now());
  const notYet = assessment.opensAt != null && new Date(assessment.opensAt).getTime() > now;
  const closed = assessment.closesAt != null && new Date(assessment.closesAt).getTime() <= now;

  async function start() {
    setStarting(true);
    try {
      const { data } = await api.fetch.POST('/api/v1/library/resources/{id}/attempts', {
        params: { path: { id: resourceId } },
      });
      if (data) router.push(`/learn/attempts/${data.id}`);
    } catch (e) {
      toast.error(userMessage(e));
      setStarting(false);
    }
  }

  const facts = [
    KIND_LABEL[assessment.kind],
    `${Number(assessment.questions)} ${Number(assessment.questions) === 1 ? 'question' : 'questions'}`,
    `${Number(assessment.totalMarks)} marks`,
    assessment.timeLimitMinutes != null
      ? `${Number(assessment.timeLimitMinutes)} minutes`
      : 'No time limit',
    max == null ? 'Unlimited attempts' : `${max} ${max === 1 ? 'attempt' : 'attempts'}`,
  ];

  return (
    <Card>
      <CardHeader title="Take the assessment" description={facts.join(' · ')} />
      <CardBody className="flex flex-col gap-4">
        {assessment.instructions ? (
          <p className="text-body text-ink-2 whitespace-pre-line">{assessment.instructions}</p>
        ) : null}
        {assessment.closesAt ? (
          <p className="text-body-s text-ink-3">Closes {formatDateTime(assessment.closesAt)}.</p>
        ) : null}
        {assessment.timeLimitMinutes != null ? (
          <Alert tone="info" title="The clock starts when you begin">
            {
              "Your answers save as you go. If time runs out, what you've saved is handed in for you."
            }
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          {open ? (
            <Button onClick={() => router.push(`/learn/attempts/${open.id}`)}>
              Resume your attempt
            </Button>
          ) : notYet ? (
            <p className="text-body text-ink-2">Opens {formatDateTime(assessment.opensAt!)}.</p>
          ) : closed ? (
            <p className="text-body text-ink-2">This assessment has closed.</p>
          ) : left === 0 ? (
            <p className="text-body text-ink-2">{"You've used all your attempts."}</p>
          ) : (
            <Button onClick={() => void start()} disabled={starting}>
              {list.length === 0 ? 'Start' : 'Start another attempt'}
            </Button>
          )}
          {left != null && left > 0 && !open ? (
            <span className="text-body-s text-ink-3">{left} left</span>
          ) : null}
        </div>
        {list.length > 0 ? (
          <ul aria-label="Your attempts" className="border-line border-t pt-2">
            {list.map((a) => {
              const status = ATTEMPT_STATUS[a.status];
              return (
                <li key={a.id} className="flex items-center gap-3 py-2">
                  <NextLink
                    href={`/learn/attempts/${a.id}`}
                    className="text-body text-ink hover:text-crimson flex-1 hover:underline"
                  >
                    Attempt {Number(a.number)}
                  </NextLink>
                  {a.score != null ? (
                    <span className="text-body font-semibold tabular-nums">
                      {Number(a.score)}/{Number(a.totalMarks)}
                    </span>
                  ) : null}
                  <Badge tone={status.tone}>{status.label}</Badge>
                </li>
              );
            })}
          </ul>
        ) : null}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- saving answers, also offline

type SaveState = 'saved' | 'saving' | 'offline';

const pendingKey = (attemptId: string) => `phronesis.attempt.${attemptId}.pending`;

function readPending(attemptId: string): Record<string, Response> {
  try {
    return JSON.parse(localStorage.getItem(pendingKey(attemptId)) ?? '{}') as Record<
      string,
      Response
    >;
  } catch {
    return {};
  }
}

function writePending(attemptId: string, pending: Record<string, Response>) {
  try {
    if (Object.keys(pending).length === 0) localStorage.removeItem(pendingKey(attemptId));
    else localStorage.setItem(pendingKey(attemptId), JSON.stringify(pending));
  } catch {
    // Storage may be unavailable (private browsing); answers still go straight to the server.
  }
}

/**
 * Saves answers to the server and, when the connection drops, keeps them on the device and sends them again
 * as soon as it is back, so a learner on a weak connection never loses an answer.
 */
function useAnswerSaver(attemptId: string, onTimeUp: () => void) {
  const api = useApi();
  const [state, setState] = useState<SaveState>('saved');
  const sending = useRef(false);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      let pending = readPending(attemptId);
      for (const [questionId, response] of Object.entries(pending)) {
        // While offline, retries keep saying so until one gets through.
        setState((s) => (s === 'offline' ? s : 'saving'));
        try {
          await api.fetch.PUT('/api/v1/me/attempts/{id}/answers/{questionId}', {
            params: { path: { id: attemptId, questionId } },
            body: response,
          });
          pending = readPending(attemptId);
          if (JSON.stringify(pending[questionId]) === JSON.stringify(response))
            delete pending[questionId];
          writePending(attemptId, pending);
        } catch (e) {
          if (isApiError(e) && e.isNetwork) {
            setState('offline');
            return;
          }
          if (
            isApiError(e) &&
            (e.code === 'assessment.time_up' || e.code === 'assessment.attempt_closed')
          ) {
            writePending(attemptId, {});
            onTimeUp();
            return;
          }
          delete pending[questionId];
          writePending(attemptId, pending);
          toast.error(userMessage(e));
        }
      }
      setState(Object.keys(readPending(attemptId)).length === 0 ? 'saved' : 'offline');
    } finally {
      sending.current = false;
    }
  }, [api, attemptId, onTimeUp]);

  useEffect(() => {
    void flush();
    const retry = () => void flush();
    window.addEventListener('online', retry);
    const timer = window.setInterval(retry, 15000);
    return () => {
      window.removeEventListener('online', retry);
      window.clearInterval(timer);
    };
  }, [flush]);

  const save = useCallback(
    (questionId: string, response: Response) => {
      writePending(attemptId, { ...readPending(attemptId), [questionId]: response });
      void flush();
    },
    [attemptId, flush]
  );

  return { state, save, flush, pending: () => readPending(attemptId) };
}

/** Counts down to the server's deadline. */
function useRemaining(deadline: string | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  return deadline ? Math.max(0, Math.floor((new Date(deadline).getTime() - now) / 1000)) : null;
}

function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- answering one question

function answered(q: Question, r: Response | undefined): boolean {
  if (!r) return false;
  switch (q.type) {
    case 'MultipleChoice':
    case 'MultipleSelect':
      return (r.selectedOptions?.length ?? 0) > 0;
    case 'TrueFalse':
      return r.trueFalse != null;
    case 'Matching':
      return Object.keys(r.matches ?? {}).length > 0;
    case 'Ordering':
      return (r.order?.length ?? 0) > 0;
    default:
      return (r.text ?? '').trim().length > 0;
  }
}

/** One question's answer control, as learners use it. Also the authors' preview in the question editor. */
export function AnswerInput({
  q,
  value,
  onChange,
  disabled,
}: {
  q: Question;
  value: Response | undefined;
  onChange: (r: Response, immediate: boolean) => void;
  disabled: boolean;
}) {
  const label = `Answer to question ${Number(q.position)}`;
  switch (q.type) {
    case 'MultipleChoice':
      return (
        <RadioGroup
          aria-label={label}
          disabled={disabled}
          value={value?.selectedOptions?.[0] ?? ''}
          onValueChange={(v) => onChange({ selectedOptions: [v] }, true)}
          options={(q.options ?? []).map((o) => ({ value: o.id, label: o.text }))}
        />
      );
    case 'MultipleSelect': {
      const chosen = new Set(value?.selectedOptions ?? []);
      return (
        <fieldset aria-label={label} className="flex flex-col">
          <legend className="text-body-s text-ink-3 mb-1">
            Choose every answer that is right.
          </legend>
          {(q.options ?? []).map((o) => (
            <Checkbox
              key={o.id}
              label={o.text}
              disabled={disabled}
              checked={chosen.has(o.id)}
              onCheckedChange={(on) => {
                const next = new Set(chosen);
                if (on === true) next.add(o.id);
                else next.delete(o.id);
                onChange(
                  {
                    selectedOptions: (q.options ?? [])
                      .map((x) => x.id)
                      .filter((id) => next.has(id)),
                  },
                  true
                );
              }}
            />
          ))}
        </fieldset>
      );
    }
    case 'TrueFalse':
      return (
        <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-3 sm:max-w-sm">
          {[true, false].map((v) => (
            <Button
              key={String(v)}
              role="radio"
              aria-checked={value?.trueFalse === v}
              variant={value?.trueFalse === v ? 'primary' : 'neutral'}
              disabled={disabled}
              onClick={() => onChange({ trueFalse: v }, true)}
            >
              {v ? 'True' : 'False'}
            </Button>
          ))}
        </div>
      );
    case 'Matching': {
      const matches = value?.matches ?? {};
      return (
        <ul aria-label={label} className="flex flex-col gap-3">
          {(q.prompts ?? []).map((p) => (
            <li
              key={p.id}
              className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center"
            >
              <span className="text-body text-ink font-semibold">{p.text}</span>
              <Select
                aria-label={`Match for ${p.text}`}
                disabled={disabled}
                placeholder="Choose…"
                value={matches[p.id] ?? ''}
                onValueChange={(v) => onChange({ matches: { ...matches, [p.id]: v } }, true)}
                options={(q.answers ?? []).map((a) => ({ value: a.id, label: a.text }))}
              />
            </li>
          ))}
        </ul>
      );
    }
    case 'Ordering': {
      const items = q.items ?? [];
      const order = value?.order?.length ? value.order : items.map((i) => i.id);
      const text = (id: string) => items.find((i) => i.id === id)?.text ?? '';
      const move = (from: number, to: number) => {
        const next = [...order];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item!);
        onChange({ order: next }, true);
      };
      return (
        <ol aria-label={label} className="flex flex-col gap-2">
          {order.map((id, i) => (
            <li
              key={id}
              className="border-line bg-paper flex items-center gap-2 rounded-lg border px-3 py-2"
            >
              <span className="text-ink-3 w-6 tabular-nums">{i + 1}.</span>
              <span className="text-body text-ink flex-1">{text(id)}</span>
              <Button
                size="sm"
                variant="tertiary"
                aria-label={`Move ${text(id)} up`}
                disabled={disabled || i === 0}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp aria-hidden className="size-4" />
              </Button>
              <Button
                size="sm"
                variant="tertiary"
                aria-label={`Move ${text(id)} down`}
                disabled={disabled || i === order.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ol>
      );
    }
    default:
      return (
        <Textarea
          aria-label={label}
          disabled={disabled}
          rows={q.type === 'LongAnswer' ? 10 : 2}
          maxLength={20000}
          value={value?.text ?? ''}
          onChange={(e) => onChange({ text: e.target.value }, false)}
          placeholder={q.type === 'LongAnswer' ? 'Write your answer…' : 'Your answer'}
        />
      );
  }
}

// ---------------------------------------------------------------- results

/** What the learner answered, in words: choices by their text, matches as pairs, orderings in order. */
function YourAnswer({ q }: { q: Question }) {
  const r = q.response;
  const text = (list: Question['options'], id: string) =>
    list?.find((c) => c.id === id)?.text ?? id;
  const box = 'text-ink-2 border-line border-l-2 pl-3';
  const none = <p className={`${box} italic`}>No answer given</p>;
  if (!r) return none;
  switch (q.type) {
    case 'MultipleChoice':
    case 'MultipleSelect':
      return r.selectedOptions?.length ? (
        <p className={box}>
          Your answer: {r.selectedOptions.map((id) => text(q.options, id)).join('; ')}
        </p>
      ) : (
        none
      );
    case 'TrueFalse':
      return r.trueFalse != null ? (
        <p className={box}>Your answer: {r.trueFalse ? 'True' : 'False'}</p>
      ) : (
        none
      );
    case 'Matching': {
      const matches = r.matches ?? {};
      return Object.keys(matches).length > 0 ? (
        <div className={box}>
          <p>Your answer:</p>
          <ul className="list-disc pl-5">
            {(q.prompts ?? []).map((p) => (
              <li key={p.id}>
                {p.text} → {matches[p.id] ? text(q.answers, matches[p.id]!) : 'not matched'}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        none
      );
    }
    case 'Ordering':
      return r.order?.length ? (
        <p className={box}>Your order: {r.order.map((id) => text(q.items, id)).join(' → ')}</p>
      ) : (
        none
      );
    default:
      return r.text ? <p className={`${box} whitespace-pre-line`}>{r.text}</p> : none;
  }
}

function KeyView({ q }: { q: Question }) {
  const outcome = q.outcome!;
  const k = outcome.key;
  switch (q.type) {
    case 'MultipleChoice':
    case 'MultipleSelect':
      return (
        <p>
          Right {k.options.filter((o) => o.correct).length === 1 ? 'answer' : 'answers'}:{' '}
          {k.options
            .filter((o) => o.correct)
            .map((o) => o.text)
            .join('; ')}
        </p>
      );
    case 'TrueFalse':
      return <p>Right answer: {k.trueAnswer ? 'True' : 'False'}</p>;
    case 'ShortAnswer':
      return k.acceptedAnswers.length > 0 ? (
        <p>Accepted answers: {k.acceptedAnswers.join('; ')}</p>
      ) : null;
    case 'Matching':
      return (
        <div>
          <p>Right matches:</p>
          <ul className="list-disc pl-5">
            {k.pairs.map((p) => (
              <li key={p.id}>
                {p.prompt} → {p.answer}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'Ordering':
      return <p>Right order: {k.order.map((o) => o.text).join(' → ')}</p>;
    default:
      return null;
  }
}

function Results({ attempt }: { attempt: Attempt }) {
  const status = ATTEMPT_STATUS[attempt.status];
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <Card>
        <CardBody className="flex flex-wrap items-center gap-4 py-6">
          {attempt.score != null ? (
            <div>
              <p className="text-body-s text-ink-3">Your score</p>
              <p className="text-ink font-bold tabular-nums">
                <span className="text-display-l">{Number(attempt.score)}</span>
                <span className="text-h3 text-ink-3"> / {Number(attempt.totalMarks)}</span>
              </p>
            </div>
          ) : (
            <div>
              <p className="text-body text-ink font-semibold">Handed in</p>
              <p className="text-body-s text-ink-2">
                {"Some answers are marked by hand. Your score appears here once they're marked."}
              </p>
            </div>
          )}
          <Badge tone={status.tone}>{status.label}</Badge>
          {attempt.submittedAutomatically ? <Badge>Handed in when time ran out</Badge> : null}
        </CardBody>
      </Card>
      {!attempt.answersReleased ? (
        <Alert tone="info" title="Answers come later">
          {attempt.answersReleaseAt
            ? `The right answers and explanations are shown from ${formatDateTime(attempt.answersReleaseAt)}, once the assessment closes.`
            : "The right answers for this assessment aren't shown."}
        </Alert>
      ) : (
        <ol className="flex flex-col gap-4" aria-label="Your answers">
          {attempt.questions.map((q) => {
            const o = q.outcome;
            const full = o?.score != null && Number(o.score) >= Number(q.marks);
            return (
              <li key={q.questionId}>
                <Card>
                  <CardHeader
                    title={`Question ${Number(q.position)}`}
                    action={
                      o?.awaitingGrading ? (
                        <Badge tone="gold">Being marked</Badge>
                      ) : o?.score != null ? (
                        <Badge tone={full ? 'success' : 'neutral'}>
                          {full ? (
                            <CheckCircle2 aria-hidden className="size-3" />
                          ) : (
                            <XCircle aria-hidden className="size-3" />
                          )}
                          {Number(o.score)}/{Number(q.marks)}
                        </Badge>
                      ) : null
                    }
                  />
                  <CardBody className="text-body text-ink flex flex-col gap-2">
                    <p className="whitespace-pre-line">{q.stem}</p>
                    <YourAnswer q={q} />
                    {o ? (
                      <div className="text-body-s text-ink-2 bg-parchment-2 flex flex-col gap-1 rounded-lg p-3">
                        <KeyView q={q} />
                        {o.explanation ? (
                          <p className="whitespace-pre-line">{o.explanation}</p>
                        ) : null}
                        {o.feedback ? (
                          <p className="whitespace-pre-line">
                            <span className="font-semibold">Feedback from your marker:</span>{' '}
                            {o.feedback}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </CardBody>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the player

/** Learn → an attempt: one question at a time, answers saved as you go, the server's clock; results afterwards. */
export function AttemptPlayer({ id }: { id: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const params = useMemo(() => ({ params: { path: { id } } }), [id]);
  const attempt = api.query.useQuery('get', DETAIL, params);
  const [index, setIndex] = useState(0);
  const [edits, setEdits] = useState<Record<string, Response>>(() => readPending(id));
  const [confirming, setConfirming] = useState(false);
  const typing = useRef<number | undefined>(undefined);

  const reload = useCallback(() => void attempt.refetch(), [attempt]);
  const saver = useAnswerSaver(id, reload);
  const remaining = useRemaining(
    attempt.data?.status === 'InProgress' ? attempt.data.deadline : null
  );

  // The server's saved answers, overlaid with this device's edits (including any not yet sent).
  const answers = useMemo<Record<string, Response>>(() => {
    const fromServer = Object.fromEntries(
      (attempt.data?.questions ?? [])
        .filter((q) => q.response)
        .map((q) => [q.questionId, q.response!])
    );
    return { ...fromServer, ...edits };
  }, [attempt.data, edits]);

  // When the clock reaches zero, ask the server: it hands the attempt in.
  useEffect(() => {
    if (remaining === 0) reload();
  }, [remaining, reload]);

  if (attempt.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;
  if (attempt.isError) return <ErrorState error={attempt.error} onRetry={reload} />;
  const a = attempt.data;
  const crumbs = (
    <Breadcrumbs
      className="mb-3"
      items={[
        { label: 'Library', href: '/learn/library' },
        { label: a.title, href: `/learn/library/${a.resourceId}` },
        { label: `Attempt ${Number(a.number)}` },
      ]}
    />
  );

  if (a.status !== 'InProgress') {
    return (
      <>
        {crumbs}
        <PageHeader
          title={a.title}
          description={`Attempt ${Number(a.number)} · handed in ${a.submittedAt ? formatDateTime(a.submittedAt) : ''}`}
        />
        <Results attempt={a} />
      </>
    );
  }

  const q = a.questions[index]!;
  const total = a.questions.length;
  const unanswered = a.questions.filter((x) => !answered(x, answers[x.questionId])).length;

  function change(r: Response, immediate: boolean) {
    setEdits((prev) => ({ ...prev, [q.questionId]: r }));
    window.clearTimeout(typing.current);
    if (immediate) saver.save(q.questionId, r);
    else typing.current = window.setTimeout(() => saver.save(q.questionId, r), 1200);
  }

  async function submit() {
    window.clearTimeout(typing.current);
    const current = answers[q.questionId];
    if (current && q.type !== 'MultipleChoice') saver.save(q.questionId, current);
    await saver.flush();
    if (Object.keys(saver.pending()).length > 0) {
      toast.error(
        "Some answers haven't reached Phronesis yet. Check your connection and try again."
      );
      throw new Error('pending');
    }
    try {
      const { data } = await api.fetch.POST('/api/v1/me/attempts/{id}/submit', params);
      if (data)
        queryClient.setQueryData(api.query.queryOptions('get', DETAIL, params).queryKey, data);
      toast.success('Handed in.');
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  const lowTime = remaining != null && remaining <= 300;
  return (
    <>
      {crumbs}
      <div className="bg-paper/95 border-line sticky top-0 z-10 -mx-4 mb-4 flex flex-wrap items-center gap-3 border-b px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <h1 className="text-h3 text-ink min-w-0 flex-1 truncate font-bold">{a.title}</h1>
        <span
          className={
            saver.state === 'offline'
              ? 'text-body-s text-ink-3 order-last basis-full sm:order-none sm:basis-auto'
              : 'text-body-s text-ink-3'
          }
          aria-live="polite"
        >
          {saver.state === 'offline' ? (
            <span className="text-gold inline-flex items-center gap-1">
              <CloudOff aria-hidden className="size-4" /> Offline: your answers are kept on this
              device
            </span>
          ) : saver.state === 'saving' ? (
            'Saving…'
          ) : (
            'Saved'
          )}
        </span>
        {remaining != null ? (
          <span
            role="timer"
            aria-label="Time left"
            className={`text-body inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold tabular-nums ${lowTime ? 'bg-danger text-on-danger' : 'bg-parchment-2 text-ink'}`}
          >
            <Timer aria-hidden className="size-4" />
            {clock(remaining)}
          </span>
        ) : null}
      </div>

      {index === 0 && a.instructions ? (
        <Alert tone="info" title="Instructions" className="mb-4 max-w-3xl">
          <span className="whitespace-pre-line">{a.instructions}</span>
        </Alert>
      ) : null}

      <nav aria-label="Questions" className="mb-4 flex max-w-3xl flex-wrap gap-2">
        {a.questions.map((x, i) => {
          const done = answered(x, answers[x.questionId]);
          return (
            <button
              key={x.questionId}
              type="button"
              onClick={() => setIndex(i)}
              aria-current={i === index ? 'step' : undefined}
              aria-label={`Question ${i + 1}${done ? ', answered' : ''}`}
              className={`text-body-s size-10 rounded-lg border font-semibold tabular-nums ${
                i === index
                  ? 'border-crimson bg-crimson text-on-crimson'
                  : done
                    ? 'border-success bg-success-soft text-ink'
                    : 'border-line-strong bg-paper text-ink'
              }`}
            >
              {i + 1}
            </button>
          );
        })}
      </nav>

      <Card className="max-w-3xl">
        <CardHeader
          title={`Question ${index + 1} of ${total}`}
          description={`${Number(q.marks)} ${Number(q.marks) === 1 ? 'mark' : 'marks'}`}
        />
        <CardBody className="flex flex-col gap-4">
          <p className="text-body-l text-ink whitespace-pre-line">{q.stem}</p>
          <AnswerInput
            key={q.questionId}
            q={q}
            value={answers[q.questionId]}
            onChange={change}
            disabled={remaining === 0}
          />
        </CardBody>
      </Card>

      <div className="mt-4 flex max-w-3xl flex-wrap items-center gap-3">
        <Button variant="neutral" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <ChevronLeft aria-hidden className="size-4" /> Previous
        </Button>
        {index < total - 1 ? (
          <Button variant="neutral" onClick={() => setIndex(index + 1)}>
            Next <ChevronRight aria-hidden className="size-4" />
          </Button>
        ) : null}
        <span className="flex-1" />
        <Button onClick={() => setConfirming(true)}>Hand in</Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Hand in your answers?"
        description={
          unanswered > 0
            ? `${unanswered} ${unanswered === 1 ? 'question has' : 'questions have'} no answer. You can't change anything after handing in.`
            : "You've answered every question. You can't change anything after handing in."
        }
        confirmLabel="Hand in"
        onConfirm={submit}
      />
    </>
  );
}
