'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { StudioMode } from '@/features/content/content';
import { CurriculumEditor, type CurriculumChoice } from '@/features/content/studio-sections';
import { AnswerInput, type Question, type Response } from '@/features/learning/attempt-player';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import {
  DIFFICULTY_OPTIONS,
  LIMITS,
  QUESTION_TYPES,
  QUESTION_TYPE_OPTIONS,
  bankHref,
  bankPath,
  type Difficulty,
  type QuestionDetail,
  type QuestionRequest,
  type QuestionType,
} from './questions';

const DETAIL = '/api/v1/admin/questions/{id}';

// ---------------------------------------------------------------- the draft being edited

interface Draft {
  type: QuestionType;
  stem: string;
  marks: string;
  difficulty: Difficulty;
  explanation: string;
  gradingGuide: string;
  options: { text: string; correct: boolean }[];
  trueAnswer: boolean | null;
  accepted: string[];
  pairs: { prompt: string; answer: string }[];
  order: string[];
}

const EMPTY: Draft = {
  type: 'MultipleChoice',
  stem: '',
  marks: '1',
  difficulty: 'Medium',
  explanation: '',
  gradingGuide: '',
  options: [1, 2, 3, 4].map(() => ({ text: '', correct: false })),
  trueAnswer: null,
  accepted: [''],
  pairs: [1, 2, 3].map(() => ({ prompt: '', answer: '' })),
  order: ['', '', ''],
};

function fromDetail(q: QuestionDetail): Draft {
  const c = q.current;
  const k = c.key;
  return {
    type: c.type,
    stem: c.stem,
    marks: String(Number(c.marks)),
    difficulty: c.difficulty,
    explanation: c.explanation ?? '',
    gradingGuide: c.gradingGuide ?? '',
    options: k.options.length
      ? k.options.map((o) => ({ text: o.text, correct: o.correct }))
      : EMPTY.options,
    trueAnswer: k.trueAnswer,
    accepted: k.acceptedAnswers.length ? [...k.acceptedAnswers] : [''],
    pairs: k.pairs.length
      ? k.pairs.map((p) => ({ prompt: p.prompt, answer: p.answer }))
      : EMPTY.pairs,
    order: k.order.length ? k.order.map((i) => i.text) : EMPTY.order,
  };
}

/** What the API takes: only the parts this kind of question uses, with blank rows left out. */
function toRequest(d: Draft): QuestionRequest {
  const t = d.type;
  return {
    type: t,
    stem: d.stem.trim(),
    marks: Number(d.marks) || 0,
    difficulty: d.difficulty,
    explanation: d.explanation.trim() || null,
    gradingGuide: d.gradingGuide.trim() || null,
    options:
      t === 'MultipleChoice' || t === 'MultipleSelect'
        ? d.options
            .map((o) => ({ text: o.text.trim(), correct: o.correct }))
            .filter((o) => o.text !== '')
        : null,
    trueAnswer: t === 'TrueFalse' ? d.trueAnswer : null,
    acceptedAnswers:
      t === 'ShortAnswer' ? d.accepted.map((a) => a.trim()).filter((a) => a !== '') : null,
    pairs:
      t === 'Matching'
        ? d.pairs
            .map((p) => ({ prompt: p.prompt.trim(), answer: p.answer.trim() }))
            .filter((p) => p.prompt !== '' || p.answer !== '')
        : null,
    order: t === 'Ordering' ? d.order.map((i) => i.trim()).filter((i) => i !== '') : null,
  };
}

/** The question as a learner sees it, for the preview. Matching answers and ordering items are shown mixed up. */
function asLearnerSees(d: Draft): Question {
  const r = toRequest(d);
  return {
    questionId: 'preview',
    position: 1,
    type: d.type,
    stem: r.stem || 'Your question appears here.',
    marks: r.marks,
    options: r.options?.map((o, i) => ({ id: `o${i + 1}`, text: o.text })) ?? null,
    prompts: r.pairs?.map((p, i) => ({ id: `p${i + 1}`, text: p.prompt })) ?? null,
    answers: r.pairs?.map((p, i) => ({ id: `p${i + 1}`, text: p.answer })).reverse() ?? null,
    items: r.order?.map((text, i) => ({ id: `i${i + 1}`, text })).reverse() ?? null,
    response: null,
    outcome: null,
  };
}

// ---------------------------------------------------------------- the page

/** A question in the bank: write it and its answer key, see it as learners will, place it in the curriculum. */
export function QuestionEditor({ mode, id }: { mode: StudioMode; id?: string }) {
  const api = useApi();
  const question = api.query.useQuery(
    'get',
    bankPath(mode, DETAIL),
    { params: { path: { id: id ?? '' } } },
    { enabled: id != null }
  );

  const crumbs = (title: string) => (
    <Breadcrumbs
      className="mb-3"
      items={[
        { label: mode === 'staff' ? 'Question bank' : 'My questions', href: bankHref(mode) },
        { label: title },
      ]}
    />
  );

  if (id == null)
    return (
      <>
        {crumbs('New question')}
        <PageHeader
          title="New question"
          description="Write the question and how it is marked. You can place it in the curriculum once it is saved."
        />
        <Editor mode={mode} />
      </>
    );
  if (question.isPending) return <Skeleton className="h-96 w-full" />;
  if (question.isError)
    return <ErrorState error={question.error} onRetry={() => void question.refetch()} />;
  const q = question.data;
  return (
    <>
      {crumbs(q.reference)}
      <PageHeader
        title={`Question ${q.reference}`}
        description={`${QUESTION_TYPES[q.current.type].label} · version ${Number(q.current.version)}${
          mode === 'staff' ? ` · by ${q.author.name}` : ''
        }`}
      />
      {/* Keyed on the version, so the form starts again from what was saved. */}
      <Editor
        key={`${q.id}-${Number(q.current.version)}-${q.updatedAt}`}
        mode={mode}
        question={q}
      />
    </>
  );
}

function Editor({ mode, question: q }: { mode: StudioMode; question?: QuestionDetail }) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const saved = useMemo(() => (q ? fromDetail(q) : EMPTY), [q]);
  const [d, setD] = useState<Draft>(saved);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [curriculumBusy, setCurriculumBusy] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const archived = q?.status === 'Archived';
  const editable = !archived;
  const changed = JSON.stringify(toRequest(d)) !== JSON.stringify(toRequest(saved));
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));
  const error = (field: string) => errors[field]?.join(' ');

  function store(data: QuestionDetail | undefined) {
    if (!data) return;
    queryClient.setQueryData(
      api.query.queryOptions('get', bankPath(mode, DETAIL), { params: { path: { id: data.id } } })
        .queryKey,
      data
    );
  }

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      if (q) {
        const { data } = await api.fetch.PUT(bankPath(mode, DETAIL), {
          params: { path: { id: q.id } },
          body: toRequest(d),
        });
        store(data);
        toast.success(
          data && Number(data.current.version) > Number(q.current.version)
            ? `Saved as version ${Number(data.current.version)}. Assessments keep the version they use.`
            : 'Saved.'
        );
      } else {
        const { data } = await api.fetch.POST(bankPath(mode, '/api/v1/admin/questions'), {
          body: toRequest(d),
        });
        store(data);
        toast.success('Question saved. Now place it in the curriculum.');
        router.replace(bankHref(mode, data!.id));
      }
    } catch (e) {
      if (isApiError(e) && e.isValidation) setErrors(e.fieldErrors);
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function classify(choice: CurriculumChoice) {
    if (!q) return;
    setCurriculumBusy(true);
    try {
      const { data } = await api.fetch.PUT(
        bankPath(mode, '/api/v1/admin/questions/{id}/classification'),
        { params: { path: { id: q.id } }, body: choice }
      );
      store(data);
      toast.success('Saved.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setCurriculumBusy(false);
    }
  }

  async function archive() {
    if (!q) return;
    try {
      const { data } = await api.fetch.POST(
        bankPath(mode, '/api/v1/admin/questions/{id}/archive'),
        { params: { path: { id: q.id } } }
      );
      store(data);
      toast.success('Archived. Assessments that use it keep it.');
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  return (
    <div className="grid max-w-6xl gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-5">
        {archived ? (
          <Alert tone="info" title="This question is archived">
            It can no longer be added to assessments or changed. Assessments that already use it
            keep it, and past attempts still show it.
          </Alert>
        ) : q?.current.isLocked ? (
          <Alert tone="info" title="An assessment uses this version">
            {`Saving changes makes version ${Number(q.current.version) + 1}. Assessments keep version ${Number(q.current.version)} as it is until they are updated.`}
          </Alert>
        ) : null}
        <Card>
          <CardHeader title="Question" />
          <CardBody className="flex flex-col gap-4">
            <Field label="Kind of question" hint={QUESTION_TYPES[d.type].hint} required>
              <Select
                options={QUESTION_TYPE_OPTIONS}
                value={d.type}
                disabled={!editable}
                onValueChange={(v) => set({ type: v as QuestionType })}
              />
            </Field>
            <Field
              label={d.type === 'TrueFalse' ? 'Statement' : 'Question'}
              error={error('stem')}
              required
            >
              <Textarea
                rows={4}
                maxLength={LIMITS.stem}
                value={d.stem}
                disabled={!editable}
                onChange={(e) => set({ stem: e.target.value })}
              />
            </Field>
            <div className="flex flex-wrap gap-4">
              <Field
                label="Marks"
                hint={`1 to ${LIMITS.marks}`}
                error={error('marks')}
                required
                className="w-32"
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={LIMITS.marks}
                  value={d.marks}
                  disabled={!editable}
                  onChange={(e) => set({ marks: e.target.value })}
                />
              </Field>
              <Field label="Difficulty" required className="w-44">
                <Select
                  options={DIFFICULTY_OPTIONS}
                  value={d.difficulty}
                  disabled={!editable}
                  onValueChange={(v) => set({ difficulty: v as Difficulty })}
                />
              </Field>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Answer" description={answerDescription(d.type)} />
          <CardBody className="flex flex-col gap-4">
            <AnswerKeyFields draft={d} set={set} editable={editable} error={error} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="After the answer" />
          <CardBody className="flex flex-col gap-4">
            <Field
              label="Explanation"
              optionalText="optional"
              hint="Shown to learners with the right answer, once answers are released."
              error={error('explanation')}
            >
              <Textarea
                rows={3}
                maxLength={LIMITS.text}
                value={d.explanation}
                disabled={!editable}
                onChange={(e) => set({ explanation: e.target.value })}
              />
            </Field>
            {d.type === 'ShortAnswer' || d.type === 'LongAnswer' ? (
              <Field
                label="Grading guide"
                optionalText={
                  d.type === 'ShortAnswer' ? 'needed without accepted answers' : undefined
                }
                required={d.type === 'LongAnswer'}
                hint="For whoever marks it: what a good answer contains and how marks are given. Learners don't see it."
                error={error('gradingGuide')}
              >
                <Textarea
                  rows={4}
                  maxLength={LIMITS.text}
                  value={d.gradingGuide}
                  disabled={!editable}
                  onChange={(e) => set({ gradingGuide: e.target.value })}
                />
              </Field>
            ) : null}
          </CardBody>
        </Card>
        {editable ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button loading={busy} disabled={q != null && !changed} onClick={() => void save()}>
              {q ? 'Save changes' : 'Save question'}
            </Button>
            {q && changed ? (
              <Button variant="neutral" disabled={busy} onClick={() => setD(saved)}>
                Undo changes
              </Button>
            ) : null}
            {Object.keys(errors).length > 0 ? (
              <span className="text-body-s text-danger" role="alert">
                Some answers need fixing. See the notes above.
              </span>
            ) : null}
          </div>
        ) : null}
        {q ? (
          <CurriculumEditor
            key={q.updatedAt}
            classification={q.classification}
            editable={editable}
            busy={curriculumBusy}
            tagsHint="Words to find it by in the bank, separated by commas, e.g. revision, KCSE."
            onSave={(choice) => void classify(choice)}
          />
        ) : null}
      </div>
      <div className="flex flex-col gap-5">
        {/* Starts again whenever the kind of question changes. */}
        <Preview key={d.type} draft={d} />
        {q ? (
          <Card>
            <CardHeader title="Versions" action={archived ? <Badge>Archived</Badge> : undefined} />
            <CardBody className="flex flex-col gap-3">
              <ul className="flex flex-col gap-1">
                {[...q.versions]
                  .sort((a, b) => Number(b.number) - Number(a.number))
                  .map((v) => (
                    <li key={String(v.number)} className="text-body-s flex justify-between gap-3">
                      <span className="text-ink">
                        Version {Number(v.number)}
                        {Number(v.number) === Number(q.current.version) ? ' (current)' : ''}
                      </span>
                      <span className="text-ink-3">
                        {v.isLocked ? 'Used in an assessment · ' : ''}
                        {formatDate(v.createdAt)}
                      </span>
                    </li>
                  ))}
              </ul>
              {editable ? (
                <div>
                  <Button variant="secondary" size="sm" onClick={() => setArchiving(true)}>
                    Archive question
                  </Button>
                </div>
              ) : null}
            </CardBody>
          </Card>
        ) : null}
      </div>
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title="Archive this question?"
        description="It won't be offered for new assessments and can't be changed again. Assessments that use it keep it."
        confirmLabel="Archive"
        tone="destructive"
        onConfirm={archive}
      />
    </div>
  );
}

function answerDescription(t: QuestionType): string {
  switch (t) {
    case 'MultipleChoice':
      return 'The options, with the one right answer marked.';
    case 'MultipleSelect':
      return 'The options, with every right answer marked.';
    case 'TrueFalse':
      return 'Whether the statement is true.';
    case 'ShortAnswer':
      return 'Answers that earn the marks. Leave empty to have a person mark every answer.';
    case 'LongAnswer':
      return 'A person marks long answers, using the grading guide below.';
    case 'Matching':
      return 'Each prompt with the answer that goes with it. Learners see the answers mixed up.';
    case 'Ordering':
      return 'The items in their right order. Learners see them mixed up.';
  }
}

// ---------------------------------------------------------------- the answer key, per kind of question

function AnswerKeyFields({
  draft: d,
  set,
  editable,
  error,
}: {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  editable: boolean;
  error: (field: string) => string | undefined;
}) {
  switch (d.type) {
    case 'MultipleChoice':
    case 'MultipleSelect': {
      const single = d.type === 'MultipleChoice';
      const max = LIMITS.options[d.type];
      const update = (i: number, patch: Partial<Draft['options'][number]>) =>
        set({
          options: d.options.map((o, j) =>
            j === i ? { ...o, ...patch } : single && patch.correct ? { ...o, correct: false } : o
          ),
        });
      return (
        <RowList
          legend={single ? 'Options (choose the right one)' : 'Options (tick every right one)'}
          error={error('options')}
          count={d.options.length}
          max={max}
          min={2}
          editable={editable}
          addLabel="Add an option"
          onAdd={() => set({ options: [...d.options, { text: '', correct: false }] })}
          onRemove={(i) => set({ options: d.options.filter((_, j) => j !== i) })}
          row={(i) => (
            <>
              {single ? (
                <input
                  type="radio"
                  name="correct-option"
                  className="accent-crimson size-5 shrink-0"
                  aria-label={`Option ${i + 1} is the right answer`}
                  checked={d.options[i]!.correct}
                  disabled={!editable}
                  onChange={() => update(i, { correct: true })}
                />
              ) : (
                <Checkbox
                  label={<span className="sr-only">Option {i + 1} is right</span>}
                  checked={d.options[i]!.correct}
                  disabled={!editable}
                  onCheckedChange={(on) => update(i, { correct: on === true })}
                />
              )}
              <Input
                aria-label={`Option ${i + 1}`}
                value={d.options[i]!.text}
                maxLength={LIMITS.option}
                disabled={!editable}
                onChange={(e) => update(i, { text: e.target.value })}
              />
            </>
          )}
        />
      );
    }
    case 'TrueFalse':
      return (
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">The statement is</legend>
          <RadioGroup
            aria-label="The statement is"
            value={d.trueAnswer == null ? '' : String(d.trueAnswer)}
            disabled={!editable}
            onValueChange={(v) => set({ trueAnswer: v === 'true' })}
            options={[
              { value: 'true', label: 'True' },
              { value: 'false', label: 'False' },
            ]}
          />
          {error('trueAnswer') ? (
            <p className="text-body-s text-danger">{error('trueAnswer')}</p>
          ) : null}
        </fieldset>
      );
    case 'ShortAnswer':
      return (
        <RowList
          legend="Accepted answers"
          error={error('acceptedAnswers')}
          count={d.accepted.length}
          max={LIMITS.accepted}
          min={1}
          editable={editable}
          addLabel="Add another accepted answer"
          onAdd={() => set({ accepted: [...d.accepted, ''] })}
          onRemove={(i) => set({ accepted: d.accepted.filter((_, j) => j !== i) })}
          row={(i) => (
            <Input
              aria-label={`Accepted answer ${i + 1}`}
              value={d.accepted[i]}
              maxLength={LIMITS.option}
              disabled={!editable}
              onChange={(e) =>
                set({ accepted: d.accepted.map((a, j) => (j === i ? e.target.value : a)) })
              }
            />
          )}
        />
      );
    case 'LongAnswer':
      return (
        <p className="text-body-s text-ink-2">
          There is no answer key for long answers. Write the grading guide below.
        </p>
      );
    case 'Matching':
      return (
        <RowList
          legend="Pairs"
          error={error('pairs')}
          count={d.pairs.length}
          max={LIMITS.pairs}
          min={2}
          editable={editable}
          addLabel="Add a pair"
          onAdd={() => set({ pairs: [...d.pairs, { prompt: '', answer: '' }] })}
          onRemove={(i) => set({ pairs: d.pairs.filter((_, j) => j !== i) })}
          row={(i) => {
            const update = (patch: Partial<Draft['pairs'][number]>) =>
              set({ pairs: d.pairs.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
            return (
              <div className="border-line grid flex-1 gap-2 rounded-lg border p-2 sm:grid-cols-2 sm:border-0 sm:p-0">
                <Input
                  aria-label={`Prompt ${i + 1}`}
                  placeholder="Prompt"
                  value={d.pairs[i]!.prompt}
                  maxLength={LIMITS.option}
                  disabled={!editable}
                  onChange={(e) => update({ prompt: e.target.value })}
                />
                <Input
                  aria-label={`Answer to prompt ${i + 1}`}
                  placeholder="Its answer"
                  value={d.pairs[i]!.answer}
                  maxLength={LIMITS.option}
                  disabled={!editable}
                  onChange={(e) => update({ answer: e.target.value })}
                />
              </div>
            );
          }}
        />
      );
    case 'Ordering': {
      const move = (i: number, by: number) => {
        const next = [...d.order];
        [next[i], next[i + by]] = [next[i + by]!, next[i]!];
        set({ order: next });
      };
      return (
        <RowList
          legend="Items, in the right order"
          error={error('order')}
          count={d.order.length}
          max={LIMITS.items}
          min={2}
          editable={editable}
          addLabel="Add an item"
          onAdd={() => set({ order: [...d.order, ''] })}
          onRemove={(i) => set({ order: d.order.filter((_, j) => j !== i) })}
          row={(i) => (
            <>
              <span className="text-body-s text-ink-3 w-6 shrink-0 text-right">{i + 1}.</span>
              <Input
                aria-label={`Item ${i + 1}`}
                value={d.order[i]}
                maxLength={LIMITS.option}
                disabled={!editable}
                onChange={(e) =>
                  set({ order: d.order.map((t, j) => (j === i ? e.target.value : t)) })
                }
              />
              {editable ? (
                <>
                  <IconButton
                    label={`Move item ${i + 1} up`}
                    icon={<ArrowUp aria-hidden className="size-4" />}
                    size="sm"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  />
                  <IconButton
                    label={`Move item ${i + 1} down`}
                    icon={<ArrowDown aria-hidden className="size-4" />}
                    size="sm"
                    disabled={i === d.order.length - 1}
                    onClick={() => move(i, 1)}
                  />
                </>
              ) : null}
            </>
          )}
        />
      );
    }
  }
}

/** A list of rows the author can add to and remove from, within the API's limits. */
function RowList({
  legend,
  error,
  count,
  min,
  max,
  editable,
  addLabel,
  onAdd,
  onRemove,
  row,
}: {
  legend: string;
  error: string | undefined;
  count: number;
  min: number;
  max: number;
  editable: boolean;
  addLabel: string;
  onAdd: () => void;
  onRemove: (i: number) => void;
  row: (i: number) => ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-body text-ink mb-1 font-semibold">{legend}</legend>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-2">
          {row(i)}
          {editable ? (
            <IconButton
              label={`Remove row ${i + 1}`}
              icon={<Trash2 aria-hidden className="size-4" />}
              size="sm"
              disabled={count <= min}
              onClick={() => onRemove(i)}
            />
          ) : null}
        </div>
      ))}
      {error ? (
        <p className="text-body-s text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {editable && count < max ? (
        <div>
          <Button
            variant="tertiary"
            size="sm"
            leadingIcon={<Plus aria-hidden className="size-4" />}
            onClick={onAdd}
          >
            {addLabel}
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}

// ---------------------------------------------------------------- the preview

function Preview({ draft }: { draft: Draft }) {
  const q = asLearnerSees(draft);
  const [response, setResponse] = useState<Response | undefined>(undefined);
  return (
    <Card role="region" aria-label="How learners see it">
      <CardHeader
        title="How learners see it"
        description="Try it here. Nothing you choose is saved."
      />
      <CardBody className="flex flex-col gap-4">
        <p className="text-body text-ink whitespace-pre-line">{q.stem}</p>
        <p className="text-body-s text-ink-3">
          {Number(q.marks) === 1 ? '1 mark' : `${Number(q.marks)} marks`}
        </p>
        <AnswerInput q={q} value={response} onChange={(r) => setResponse(r)} disabled={false} />
      </CardBody>
    </Card>
  );
}
