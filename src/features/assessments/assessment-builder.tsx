'use client';

import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox, RadioGroup, Switch } from '@/components/ui/choice';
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
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { STATUS, isEditable, studioHref, type StudioMode } from '@/features/content/content';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import {
  ANSWER_RELEASE,
  ASSESSMENT_KINDS,
  ASSESSMENT_KIND_OPTIONS,
  ASSESSMENT_LIMITS,
  assessmentHref,
  assessmentPath,
  fromLocalInput,
  toLocalInput,
  type AnswerRelease,
  type AssessmentDetail,
  type AssessmentKind,
} from './assessments';
import { QuestionFilters, type QuestionQuery } from './question-filters';
import { DIFFICULTY, QUESTION_TYPES, bankHref, bankPath, type QuestionSummary } from './questions';

type Row = components['schemas']['AssessmentQuestionView'];

const DETAIL = '/api/v1/admin/assessments/{id}';

/** Keeps the assessment on screen in step with each answer from the API. */
function useStore(mode: StudioMode) {
  const api = useApi();
  const queryClient = useQueryClient();
  return (data: AssessmentDetail | undefined) => {
    if (data)
      queryClient.setQueryData(
        api.query.queryOptions('get', assessmentPath(mode, DETAIL), {
          params: { path: { id: data.id } },
        }).queryKey,
        data
      );
  };
}

/**
 * An online assessment's questions and settings. Its title, curriculum, licence and review happen on the resource
 * it is published as; sending that resource for review freezes the questions and settings shown here.
 */
export function AssessmentBuilder({ mode, id }: { mode: StudioMode; id: string }) {
  const api = useApi();
  const assessment = api.query.useQuery('get', assessmentPath(mode, DETAIL), {
    params: { path: { id } },
  });
  const store = useStore(mode);

  if (assessment.isPending) return <Skeleton className="h-96 w-full" />;
  if (assessment.isError)
    return <ErrorState error={assessment.error} onRetry={() => void assessment.refetch()} />;
  const a = assessment.data;
  const editable = isEditable(a.resourceStatus);

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: mode === 'staff' ? 'Content' : 'My resources', href: studioHref(mode) },
          { label: a.title, href: studioHref(mode, a.resourceId) },
          { label: 'Questions and settings' },
        ]}
      />
      <PageHeader
        title={a.title}
        description={`${a.reference} · ${ASSESSMENT_KINDS[a.kind].label} · published as ${a.resourceReference}${
          mode === 'staff' ? ` · by ${a.author.name}` : ''
        }`}
        actions={
          <Button asChild variant="secondary">
            <NextLink href={studioHref(mode, a.resourceId)}>
              Curriculum, licence and review
            </NextLink>
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusPill tone={STATUS[a.resourceStatus].tone}>
          {STATUS[a.resourceStatus].label}
        </StatusPill>
        <span className="text-body-s text-ink-3">
          {a.questions.length === 1 ? '1 question' : `${a.questions.length} questions`} ·{' '}
          {Number(a.totalMarks)} marks
        </span>
      </div>
      {!editable && a.resourceStatus !== 'Archived' ? (
        <Alert
          tone="info"
          title="These questions and settings can't be changed now"
          className="mb-5 max-w-6xl"
        >
          {a.resourceStatus === 'Published'
            ? 'They are live. To change them, start a new version of the resource: learners keep taking the live one until the new one is reviewed and published.'
            : 'They were frozen when the resource was sent for review, so the reviewers see exactly what learners will take.'}
        </Alert>
      ) : null}
      <div className="grid max-w-6xl gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* Keyed on the saved list, so the order starts again from what the API holds. */}
        <QuestionsCard
          key={a.questions.map((q) => q.questionId).join()}
          mode={mode}
          assessment={a}
          editable={editable}
          onSaved={store}
        />
        <div className="flex flex-col gap-5">
          <SettingsCard
            key={JSON.stringify([a.settings, a.instructions])}
            mode={mode}
            assessment={a}
            editable={editable}
            onSaved={store}
          />
          {a.versions.length > 0 ? (
            <Card>
              <CardHeader
                title="Sent for review"
                description="Each time the resource is sent for review, the questions and settings are frozen as a version."
              />
              <CardBody>
                <ul className="flex flex-col gap-1">
                  {[...a.versions]
                    .sort((x, y) => Number(y.number) - Number(x.number))
                    .map((v) => (
                      <li key={String(v.number)} className="text-body-s flex justify-between gap-3">
                        <span className="text-ink">
                          Version {Number(v.number)}: {Number(v.questions)} questions,{' '}
                          {Number(v.totalMarks)} marks
                        </span>
                        <span className="text-ink-3 whitespace-nowrap">
                          {formatDate(v.createdAt)}
                        </span>
                      </li>
                    ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- questions

function QuestionsCard({
  mode,
  assessment: a,
  editable,
  onSaved,
}: {
  mode: StudioMode;
  assessment: AssessmentDetail;
  editable: boolean;
  onSaved: (a: AssessmentDetail | undefined) => void;
}) {
  const api = useApi();
  const [rows, setRows] = useState<Row[]>(a.questions);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed =
    rows.map((r) => r.questionId).join() !== a.questions.map((q) => q.questionId).join();
  const total = rows.reduce((sum, r) => sum + Number(r.marks), 0);
  const archived = rows.filter((r) => r.status === 'Archived');

  const move = (i: number, by: number) => {
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    setRows(next);
  };

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.PUT(
        assessmentPath(mode, '/api/v1/admin/assessments/{id}/questions'),
        {
          params: { path: { id: a.id } },
          body: { questions: rows.map((r) => r.questionId) },
        }
      );
      onSaved(data);
      toast.success('Questions saved.');
    } catch (e) {
      if (isApiError(e) && e.isValidation) setError(Object.values(e.fieldErrors).flat().join(' '));
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Questions"
        description={`${rows.length === 1 ? '1 question' : `${rows.length} questions`}, ${total} marks in all. Learners see them in this order unless you shuffle them.`}
        action={
          editable && rows.length < ASSESSMENT_LIMITS.questions ? (
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<Plus aria-hidden className="size-4" />}
              onClick={() => setPicking(true)}
            >
              Add questions
            </Button>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        {archived.length > 0 ? (
          <Alert tone="warning" title="Archived questions">
            {`${archived.map((r) => r.reference).join(', ')} ${archived.length === 1 ? 'is' : 'are'} archived. Remove ${archived.length === 1 ? 'it' : 'them'} before sending the resource for review.`}
          </Alert>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState title="No questions yet">
            {editable
              ? 'Add questions from the bank. Write new ones in the bank first.'
              : 'This version has no questions.'}
          </EmptyState>
        ) : (
          <ol className="flex flex-col" aria-label="Questions, in order">
            {rows.map((r, i) => (
              <li
                key={r.questionId}
                className="border-line flex items-start gap-3 border-b py-3 last:border-b-0"
              >
                <span className="text-body-s text-ink-3 w-6 shrink-0 pt-0.5 text-right">
                  {i + 1}.
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <NextLink
                    href={bankHref(mode, r.questionId)}
                    className="text-body text-ink hover:text-crimson line-clamp-2 hover:underline"
                  >
                    {r.stem}
                  </NextLink>
                  <div className="text-body-s text-ink-3 flex flex-wrap items-center gap-2">
                    <span>
                      {r.reference} · {QUESTION_TYPES[r.type].label} ·{' '}
                      {Number(r.marks) === 1 ? '1 mark' : `${Number(r.marks)} marks`}
                    </span>
                    <Badge tone={DIFFICULTY[r.difficulty].tone}>
                      {DIFFICULTY[r.difficulty].label}
                    </Badge>
                    {r.status === 'Archived' ? (
                      <Badge tone="warning">
                        <AlertTriangle aria-hidden className="size-3" /> Archived
                      </Badge>
                    ) : null}
                  </div>
                </div>
                {editable ? (
                  <div className="flex shrink-0">
                    <IconButton
                      label={`Move question ${i + 1} up`}
                      icon={<ArrowUp aria-hidden className="size-4" />}
                      size="sm"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    />
                    <IconButton
                      label={`Move question ${i + 1} down`}
                      icon={<ArrowDown aria-hidden className="size-4" />}
                      size="sm"
                      disabled={i === rows.length - 1}
                      onClick={() => move(i, 1)}
                    />
                    <IconButton
                      label={`Remove question ${i + 1}`}
                      icon={<Trash2 aria-hidden className="size-4" />}
                      size="sm"
                      onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {error ? (
          <p className="text-body-s text-danger" role="alert">
            {error}
          </p>
        ) : null}
        {editable ? (
          <div className="flex flex-wrap gap-3">
            <Button loading={busy} disabled={!changed} onClick={() => void save()}>
              Save questions
            </Button>
            {changed ? (
              <Button variant="neutral" disabled={busy} onClick={() => setRows(a.questions)}>
                Undo changes
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardBody>
      {picking ? (
        <QuestionPicker
          mode={mode}
          chosen={new Set(rows.map((r) => r.questionId))}
          room={ASSESSMENT_LIMITS.questions - rows.length}
          onClose={() => setPicking(false)}
          onAdd={(added) => {
            setRows([...rows, ...added]);
            setPicking(false);
          }}
        />
      ) : null}
    </Card>
  );
}

const toRow = (q: QuestionSummary): Row => ({
  questionId: q.id,
  reference: q.reference,
  type: q.type,
  stem: q.stem,
  marks: q.marks,
  difficulty: q.difficulty,
  status: q.status,
  currentVersion: 0,
});

/** Finds questions in the bank (a teacher's own, for teachers) and adds the ones ticked or drawn at random. */
function QuestionPicker({
  mode,
  chosen,
  room,
  onClose,
  onAdd,
}: {
  mode: StudioMode;
  chosen: ReadonlySet<string>;
  room: number;
  onClose: () => void;
  onAdd: (rows: Row[]) => void;
}) {
  const api = useApi();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<QuestionQuery>({});
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Row[]>([]);
  const [count, setCount] = useState('5');
  const [drawing, setDrawing] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const criteria = { ...filters, search: query || undefined };

  // Staff search the whole bank; teachers their own questions. Both take the same filters.
  const list = api.query.useQuery('get', bankPath(mode, '/api/v1/admin/questions'), {
    params: { query: { ...criteria, page, size: 10 } },
  });
  const pagination = list.data?.meta.pagination;
  const isPicked = (id: string) => picked.some((p) => p.questionId === id);
  const left = room - picked.length;

  /** Picks questions at random from everything matching the filters (up to 300), skipping ones already chosen. */
  async function draw() {
    const want = Math.min(Number(count) || 0, left);
    if (want < 1) return;
    setDrawing(true);
    setDrawn(null);
    try {
      const pool: QuestionSummary[] = [];
      for (let p = 1; p <= 3; p++) {
        const { data } = await api.fetch.GET(bankPath(mode, '/api/v1/admin/questions'), {
          params: { query: { ...criteria, page: p, size: 100 } },
        });
        if (!data) break;
        pool.push(...data.data);
        if (p >= Number(data.meta.pagination.totalPages)) break;
      }
      const open = pool.filter((q) => !chosen.has(q.id) && !isPicked(q.id));
      for (let i = open.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [open[i], open[j]] = [open[j]!, open[i]!];
      }
      const taken = open.slice(0, want);
      setPicked([...picked, ...taken.map(toRow)]);
      setDrawn(
        taken.length === 0
          ? 'No matching questions are left to draw.'
          : taken.length < want
            ? `Only ${taken.length} matching ${taken.length === 1 ? 'question was' : 'questions were'} left, and ${taken.length === 1 ? 'it is' : 'all are'} ticked.`
            : `${taken.length} drawn at random and ticked: ${taken.map((q) => q.reference).join(', ')}. Untick any you don't want.`
      );
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setDrawing(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="lg"
        title="Add questions"
        description={
          mode === 'staff'
            ? 'Questions from the bank. Archived questions are not offered.'
            : 'Your own questions. Write new ones under My questions.'
        }
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral">Cancel</Button>
            </DialogClose>
            <Button disabled={picked.length === 0} onClick={() => onAdd(picked)}>
              {picked.length === 1 ? 'Add 1 question' : `Add ${picked.length} questions`}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(search.trim());
              setPage(1);
            }}
          >
            <Field label="Search wording or references" className="min-w-56 flex-1">
              <Input value={search} onChange={(e) => setSearch(e.target.value)} />
            </Field>
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>
          <div className="flex flex-wrap items-end gap-2">
            <QuestionFilters
              value={filters}
              onChange={(next) => {
                setFilters(next);
                setPage(1);
              }}
            />
          </div>
          <div className="bg-parchment-2 flex flex-wrap items-end gap-3 rounded-lg p-3">
            <Field
              label="Draw at random"
              hint="From the questions matching the search and filters above."
              className="w-40"
            >
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={Math.max(left, 1)}
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </Field>
            <Button
              variant="secondary"
              loading={drawing}
              disabled={left < 1 || !(Number(count) >= 1)}
              onClick={() => void draw()}
            >
              Draw questions
            </Button>
            {drawn ? (
              <p className="text-body-s text-ink-2 basis-full" role="status">
                {drawn}
              </p>
            ) : null}
          </div>
          {list.isPending ? (
            <Spinner />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : list.data.data.length === 0 ? (
            <EmptyState title={query ? 'Nothing matches' : 'No questions yet'}>
              {query ? 'Try other words.' : 'Write questions in the bank first.'}
            </EmptyState>
          ) : (
            <ul className="flex flex-col" aria-label="Questions found">
              {list.data.data.map((q) => {
                const already = chosen.has(q.id);
                return (
                  <li
                    key={q.id}
                    className="border-line flex items-start gap-3 border-b py-2 last:border-b-0"
                  >
                    <Checkbox
                      label={
                        <span className="flex flex-col">
                          <span className="text-body text-ink line-clamp-2">{q.stem}</span>
                          <span className="text-body-s text-ink-3">
                            {q.reference} · {QUESTION_TYPES[q.type].label} · {Number(q.marks)}{' '}
                            {Number(q.marks) === 1 ? 'mark' : 'marks'} ·{' '}
                            {DIFFICULTY[q.difficulty].label}
                            {already ? ' · already added' : ''}
                          </span>
                        </span>
                      }
                      checked={already || isPicked(q.id)}
                      disabled={already || (!isPicked(q.id) && picked.length >= room)}
                      onCheckedChange={(on) =>
                        setPicked(
                          on === true
                            ? [...picked, toRow(q)]
                            : picked.filter((p) => p.questionId !== q.id)
                        )
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="questions"
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- settings

function SettingsCard({
  mode,
  assessment: a,
  editable,
  onSaved,
}: {
  mode: StudioMode;
  assessment: AssessmentDetail;
  editable: boolean;
  onSaved: (a: AssessmentDetail | undefined) => void;
}) {
  const api = useApi();
  const s = a.settings;
  const timed = a.kind !== 'TopicalExercise';
  const [timeLimit, setTimeLimit] = useState(
    s.timeLimitMinutes == null ? '' : String(Number(s.timeLimitMinutes))
  );
  const [attempts, setAttempts] = useState(
    s.maxAttempts == null ? '' : String(Number(s.maxAttempts))
  );
  const [opensAt, setOpensAt] = useState(toLocalInput(s.opensAt));
  const [closesAt, setClosesAt] = useState(toLocalInput(s.closesAt));
  const [release, setRelease] = useState<AnswerRelease>(s.answerRelease);
  const [shuffleQuestions, setShuffleQuestions] = useState(s.shuffleQuestions);
  const [shuffleOptions, setShuffleOptions] = useState(s.shuffleOptions);
  const [instructions, setInstructions] = useState(a.instructions ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const error = (field: string) => errors[field]?.join(' ');

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const { data } = await api.fetch.PUT(
        assessmentPath(mode, '/api/v1/admin/assessments/{id}/settings'),
        {
          params: { path: { id: a.id } },
          body: {
            timeLimitMinutes: timeLimit.trim() === '' ? null : Number(timeLimit),
            maxAttempts: attempts.trim() === '' ? null : Number(attempts),
            opensAt: fromLocalInput(opensAt),
            closesAt: fromLocalInput(closesAt),
            answerRelease: release,
            shuffleQuestions,
            shuffleOptions,
            instructions: instructions.trim() || null,
          },
        }
      );
      onSaved(data);
      toast.success('Settings saved.');
    } catch (e) {
      if (isApiError(e) && e.isValidation) setErrors(e.fieldErrors);
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Settings" />
      <CardBody className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Time limit (minutes)"
            optionalText={timed ? undefined : 'optional'}
            required={timed}
            hint={timed ? `1 to ${ASSESSMENT_LIMITS.timeLimit}` : 'Leave empty for no time limit.'}
            error={error('timeLimitMinutes')}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={ASSESSMENT_LIMITS.timeLimit}
              value={timeLimit}
              disabled={!editable}
              onChange={(e) => setTimeLimit(e.target.value)}
            />
          </Field>
          <Field
            label="Attempts allowed"
            optionalText="optional"
            hint={`1 to ${ASSESSMENT_LIMITS.attempts}, or empty for as many as they like.`}
            error={error('maxAttempts')}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={ASSESSMENT_LIMITS.attempts}
              value={attempts}
              disabled={!editable}
              onChange={(e) => setAttempts(e.target.value)}
            />
          </Field>
          <Field
            label="Opens"
            optionalText="optional"
            hint="Your local time. Empty: open once published."
            error={error('opensAt')}
          >
            <Input
              type="datetime-local"
              value={opensAt}
              disabled={!editable}
              onChange={(e) => setOpensAt(e.target.value)}
            />
          </Field>
          <Field
            label="Closes"
            optionalText="optional"
            hint="Your local time. Attempts in progress end then."
            error={error('closesAt')}
          >
            <Input
              type="datetime-local"
              value={closesAt}
              disabled={!editable}
              onChange={(e) => setClosesAt(e.target.value)}
            />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-1">
          <legend className="text-body text-ink mb-1 font-semibold">
            Learners see the right answers
          </legend>
          <RadioGroup
            aria-label="Learners see the right answers"
            value={release}
            disabled={!editable}
            onValueChange={(v) => setRelease(v as AnswerRelease)}
            options={(Object.keys(ANSWER_RELEASE) as AnswerRelease[]).map((value) => ({
              value,
              label: ANSWER_RELEASE[value].label,
              description: ANSWER_RELEASE[value].hint,
            }))}
          />
          {error('answerRelease') ? (
            <p className="text-body-s text-danger" role="alert">
              {error('answerRelease')}
            </p>
          ) : null}
        </fieldset>
        <div className="flex flex-col">
          <Switch
            label="Shuffle the questions"
            description="Each learner gets them in a different order."
            checked={shuffleQuestions}
            disabled={!editable}
            onCheckedChange={setShuffleQuestions}
          />
          <Switch
            label="Shuffle the options"
            description="Choices in multiple choice questions appear in a different order."
            checked={shuffleOptions}
            disabled={!editable}
            onCheckedChange={setShuffleOptions}
          />
        </div>
        <Field
          label="Instructions"
          optionalText="optional"
          hint="Shown before learners start, and at the top while they answer."
          error={error('instructions')}
        >
          <Textarea
            rows={3}
            maxLength={ASSESSMENT_LIMITS.instructions}
            value={instructions}
            disabled={!editable}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </Field>
        {editable ? (
          <div>
            <Button loading={busy} onClick={() => void save()}>
              Save settings
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- starting one

/** Starts an assessment and the resource it will be published as, then opens it to choose questions. */
export function NewAssessmentDialog({
  mode,
  open,
  onClose,
}: {
  mode: StudioMode;
  open: boolean;
  onClose: () => void;
}) {
  const api = useApi();
  const router = useRouter();
  const [kind, setKind] = useState<AssessmentKind>('TopicalExercise');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!title.trim()) {
      setError('Enter a title.');
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(assessmentPath(mode, '/api/v1/admin/assessments'), {
        body: { kind, title: title.trim(), description: description.trim() || null },
      });
      toast.success('Assessment started. Now add its questions.');
      router.push(assessmentHref(mode, data!.id));
    } catch (e) {
      toast.error(userMessage(e));
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        title="New online assessment"
        description="Learners take it on Phronesis and objective answers are marked automatically. It is published as a library resource after review."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={() => void create()} loading={busy}>
              Start assessment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <legend className="text-body text-ink mb-1 font-semibold">Kind of assessment</legend>
            <RadioGroup
              aria-label="Kind of assessment"
              value={kind}
              onValueChange={(v) => setKind(v as AssessmentKind)}
              options={ASSESSMENT_KIND_OPTIONS}
            />
          </fieldset>
          <Field label="Title" error={error} required>
            <Input
              value={title}
              maxLength={200}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
            />
          </Field>
          <Field label="Description" optionalText="optional" hint="What learners will find in it.">
            <Textarea
              value={description}
              maxLength={2000}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- on the resource

/** In the content studio, for a resource that is an online assessment: in place of a file, its questions. */
export function AssessmentLinkCard({
  mode,
  assessmentId,
}: {
  mode: StudioMode;
  assessmentId: string;
}) {
  const api = useApi();
  const assessment = api.query.useQuery('get', assessmentPath(mode, DETAIL), {
    params: { path: { id: assessmentId } },
  });
  const a = assessment.data;
  return (
    <Card>
      <CardHeader
        title="Online assessment"
        description="Learners take it on Phronesis. Its questions and settings are frozen when you send it for review."
      />
      <CardBody className="flex flex-wrap items-center justify-between gap-3">
        {assessment.isPending ? (
          <Spinner />
        ) : assessment.isError ? (
          <ErrorState error={assessment.error} onRetry={() => void assessment.refetch()} />
        ) : (
          <p className="text-body text-ink">
            {ASSESSMENT_KINDS[a!.kind].label}:{' '}
            {a!.questions.length === 1 ? '1 question' : `${a!.questions.length} questions`},{' '}
            {Number(a!.totalMarks)} marks
            {a!.settings.timeLimitMinutes != null
              ? `, ${Number(a!.settings.timeLimitMinutes)} minutes`
              : ''}
          </p>
        )}
        <Button asChild variant="secondary">
          <NextLink href={assessmentHref(mode, assessmentId)}>Questions and settings</NextLink>
        </Button>
      </CardBody>
    </Card>
  );
}
