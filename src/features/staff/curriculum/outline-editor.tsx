'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { cn } from '@/lib/utils';
import { ItemDialog, type ItemField, type ItemValues } from './item-dialog';

type Outline = components['schemas']['SubjectOutline'];
type StrandNode = components['schemas']['StrandNode'];
type SubStrandNode = components['schemas']['SubStrandNode'];
type OrderedKind = components['schemas']['OrderedKind'];

const OUTLINE = '/api/v1/admin/curriculum/grades/{grade}/subjects/{code}';

const NUMBER = (hint: string): ItemField => ({
  name: 'number',
  label: 'Number',
  required: true,
  narrow: true,
  hint,
});
const NAME: ItemField = { name: 'name', label: 'Name', required: true };
const LESSONS: ItemField = {
  name: 'lessons',
  label: 'Suggested lessons',
  kind: 'number',
  narrow: true,
  hint: 'From the curriculum design. Leave blank if it gives none.',
};
const OUTCOME: ItemField = {
  name: 'text',
  label: 'Learning outcome',
  kind: 'textarea',
  required: true,
  hint: 'Completes "By the end of the sub-strand, the learner should be able to…", e.g. "read and write numbers up to 1,000,000".',
};

interface Editing {
  title: string;
  fields: readonly ItemField[];
  initial?: ItemValues;
  submitLabel: string;
  run: (values: ItemValues) => Promise<Outline | undefined>;
}

/** Staff Console → Curriculum → one subject in one grade: its strands, sub-strands and learning outcomes. */
export function OutlineEditor({ grade, code }: { grade: number; code: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const params = { params: { path: { grade, code } } };
  const outline = api.query.useQuery('get', OUTLINE, params);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [prerequisitesFor, setPrerequisitesFor] = useState<SubStrandNode | null>(null);

  const store = (data: Outline | undefined) => {
    if (data)
      queryClient.setQueryData(api.query.queryOptions('get', OUTLINE, params).queryKey, data);
  };

  async function act(work: () => Promise<{ data?: Outline }>, done?: string) {
    try {
      store((await work()).data);
      if (done) toast.success(done);
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  const move = (
    kind: OrderedKind,
    parentId: string,
    ids: readonly string[],
    index: number,
    by: -1 | 1
  ) => {
    const next = [...ids];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    return act(() =>
      api.fetch.PUT('/api/v1/admin/curriculum/order', { body: { kind, parentId, ids: next } })
    );
  };

  const editStrand = (s: StrandNode) =>
    setEditing({
      title: `Change strand ${s.number}`,
      fields: [NUMBER('e.g. 1.0'), NAME],
      initial: { number: s.number, name: s.name },
      submitLabel: 'Save',
      run: async (v) =>
        (
          await api.fetch.PATCH('/api/v1/admin/curriculum/strands/{id}', {
            params: { path: { id: s.id } },
            body: { number: v.number!.trim(), name: v.name!, archived: null },
          })
        ).data,
    });

  const editSub = (s: SubStrandNode) =>
    setEditing({
      title: `Change sub-strand ${s.number}`,
      fields: [NUMBER('e.g. 1.2'), NAME, LESSONS],
      initial: {
        number: s.number,
        name: s.name,
        lessons: s.lessons == null ? '' : String(s.lessons),
      },
      submitLabel: 'Save',
      run: async (v) =>
        (
          await api.fetch.PATCH('/api/v1/admin/curriculum/sub-strands/{id}', {
            params: { path: { id: s.id } },
            body: {
              number: v.number!.trim(),
              name: v.name!,
              setLessons: true,
              lessons: v.lessons?.trim() ? Number(v.lessons) : null,
              archived: null,
              prerequisites: null,
            },
          })
        ).data,
    });

  if (outline.isPending) return <Skeleton className="h-96 w-full" />;
  if (outline.isError)
    return <ErrorState error={outline.error} onRetry={() => void outline.refetch()} />;
  const data = outline.data;
  const strandIds = data.strands.map((s) => s.id);

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: 'Curriculum', href: '/staff/curriculum' },
          { label: `${data.subjectName}, ${data.gradeName}` },
        ]}
      />
      <PageHeader
        title={`${data.subjectName}, ${data.gradeName}`}
        description="Strands, sub-strands and learning outcomes as in the curriculum design. Learners see everything that isn't archived."
        actions={
          <Button
            onClick={() =>
              setEditing({
                title: 'Add a strand',
                fields: [NUMBER('e.g. 1.0'), NAME],
                submitLabel: 'Add strand',
                run: async (v) =>
                  (
                    await api.fetch.POST(
                      '/api/v1/admin/curriculum/grades/{grade}/subjects/{code}/strands',
                      {
                        params: { path: { grade, code } },
                        body: { number: v.number!.trim(), name: v.name! },
                      }
                    )
                  ).data,
              })
            }
          >
            Add a strand
          </Button>
        }
      />
      {!data.isOffered ? (
        <p className="text-body text-ink-2 mb-4">
          This subject isn&apos;t offered in this grade at the moment, so learners don&apos;t see
          this outline.
        </p>
      ) : null}

      {data.strands.length === 0 ? (
        <EmptyState title="No strands yet">
          Add the first strand from the curriculum design.
        </EmptyState>
      ) : (
        <ol className="flex max-w-5xl flex-col gap-5" aria-label="Strands">
          {data.strands.map((strand, si) => {
            const subIds = strand.subStrands.map((s) => s.id);
            return (
              <li key={strand.id}>
                <Card className={cn(strand.isArchived && 'opacity-70')}>
                  <CardHeader
                    title={
                      <>
                        {strand.number} {strand.name}{' '}
                        {strand.isArchived ? <Badge>Archived</Badge> : null}
                      </>
                    }
                    action={
                      <Actions
                        label={`strand ${strand.number}`}
                        first={si === 0}
                        last={si === data.strands.length - 1}
                        archived={strand.isArchived}
                        onUp={() => move('Strand', data.offeringId, strandIds, si, -1)}
                        onDown={() => move('Strand', data.offeringId, strandIds, si, 1)}
                        onEdit={() => editStrand(strand)}
                        onArchive={(archived) =>
                          act(() =>
                            api.fetch.PATCH('/api/v1/admin/curriculum/strands/{id}', {
                              params: { path: { id: strand.id } },
                              body: { number: null, name: null, archived },
                            })
                          )
                        }
                      />
                    }
                  />
                  <CardBody className="flex flex-col gap-4">
                    {strand.subStrands.length > 0 ? (
                      <ol
                        className="divide-line flex flex-col divide-y"
                        aria-label={`Sub-strands of ${strand.number}`}
                      >
                        {strand.subStrands.map((sub, i) => (
                          <SubStrandRow
                            key={sub.id}
                            sub={sub}
                            first={i === 0}
                            last={i === strand.subStrands.length - 1}
                            onUp={() => move('SubStrand', strand.id, subIds, i, -1)}
                            onDown={() => move('SubStrand', strand.id, subIds, i, 1)}
                            onEdit={() => editSub(sub)}
                            onPrerequisites={() => setPrerequisitesFor(sub)}
                            onArchive={(archived) =>
                              act(() =>
                                api.fetch.PATCH('/api/v1/admin/curriculum/sub-strands/{id}', {
                                  params: { path: { id: sub.id } },
                                  body: {
                                    number: null,
                                    name: null,
                                    setLessons: false,
                                    lessons: null,
                                    archived,
                                    prerequisites: null,
                                  },
                                })
                              )
                            }
                            onAddOutcome={() =>
                              setEditing({
                                title: `Add a learning outcome to ${sub.number}`,
                                fields: [OUTCOME],
                                submitLabel: 'Add outcome',
                                run: async (v) =>
                                  (
                                    await api.fetch.POST(
                                      '/api/v1/admin/curriculum/sub-strands/{id}/outcomes',
                                      {
                                        params: { path: { id: sub.id } },
                                        body: { text: v.text! },
                                      }
                                    )
                                  ).data,
                              })
                            }
                            onMoveOutcome={(ids, index, by) =>
                              move('Outcome', sub.id, ids, index, by)
                            }
                            onEditOutcome={(o) =>
                              setEditing({
                                title: 'Change the learning outcome',
                                fields: [OUTCOME],
                                initial: { text: o.text },
                                submitLabel: 'Save',
                                run: async (v) =>
                                  (
                                    await api.fetch.PATCH(
                                      '/api/v1/admin/curriculum/outcomes/{id}',
                                      {
                                        params: { path: { id: o.id } },
                                        body: { text: v.text!, archived: null },
                                      }
                                    )
                                  ).data,
                              })
                            }
                            onArchiveOutcome={(id, archived) =>
                              act(() =>
                                api.fetch.PATCH('/api/v1/admin/curriculum/outcomes/{id}', {
                                  params: { path: { id } },
                                  body: { text: null, archived },
                                })
                              )
                            }
                          />
                        ))}
                      </ol>
                    ) : null}
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setEditing({
                            title: `Add a sub-strand to ${strand.number}`,
                            fields: [NUMBER('e.g. 1.2'), NAME, LESSONS],
                            submitLabel: 'Add sub-strand',
                            run: async (v) =>
                              (
                                await api.fetch.POST(
                                  '/api/v1/admin/curriculum/strands/{id}/sub-strands',
                                  {
                                    params: { path: { id: strand.id } },
                                    body: {
                                      number: v.number!.trim(),
                                      name: v.name!,
                                      lessons: v.lessons?.trim() ? Number(v.lessons) : null,
                                    },
                                  }
                                )
                              ).data,
                          })
                        }
                      >
                        Add a sub-strand
                      </Button>
                    </div>
                  </CardBody>
                </Card>
              </li>
            );
          })}
        </ol>
      )}

      <ItemDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.title ?? ''}
        fields={editing?.fields ?? []}
        initial={editing?.initial}
        submitLabel={editing?.submitLabel ?? 'Save'}
        onSubmit={async (values) => {
          store(await editing!.run(values));
          toast.success('Saved.');
        }}
      />
      <PrerequisitesDialog
        sub={prerequisitesFor}
        subjectCode={code}
        onClose={() => setPrerequisitesFor(null)}
        onSaved={store}
      />
    </>
  );
}

function Actions({
  label,
  first,
  last,
  archived,
  onUp,
  onDown,
  onEdit,
  onArchive,
}: {
  label: string;
  first: boolean;
  last: boolean;
  archived: boolean;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onArchive: (archived: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <IconButton
        label={`Move ${label} up`}
        size="sm"
        icon={<ArrowUp />}
        disabled={first}
        onClick={onUp}
      />
      <IconButton
        label={`Move ${label} down`}
        size="sm"
        icon={<ArrowDown />}
        disabled={last}
        onClick={onDown}
      />
      <Button variant="tertiary" size="sm" aria-label={`Change ${label}`} onClick={onEdit}>
        Change
      </Button>
      <Button
        variant="tertiary"
        size="sm"
        aria-label={`${archived ? 'Restore' : 'Archive'} ${label}`}
        onClick={() => onArchive(!archived)}
      >
        {archived ? 'Restore' : 'Archive'}
      </Button>
    </div>
  );
}

function SubStrandRow({
  sub,
  first,
  last,
  onUp,
  onDown,
  onEdit,
  onPrerequisites,
  onArchive,
  onAddOutcome,
  onMoveOutcome,
  onEditOutcome,
  onArchiveOutcome,
}: {
  sub: SubStrandNode;
  first: boolean;
  last: boolean;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onPrerequisites: () => void;
  onArchive: (archived: boolean) => void;
  onAddOutcome: () => void;
  onMoveOutcome: (ids: readonly string[], index: number, by: -1 | 1) => void;
  onEditOutcome: (o: components['schemas']['OutcomeNode']) => void;
  onArchiveOutcome: (id: string, archived: boolean) => void;
}) {
  const outcomeIds = sub.outcomes.map((o) => o.id);
  return (
    <li
      className={cn(
        'flex flex-col gap-3 py-4 first:pt-0 last:pb-0',
        sub.isArchived && 'opacity-70'
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body text-ink font-semibold">
            {sub.number} {sub.name} {sub.isArchived ? <Badge>Archived</Badge> : null}
          </span>
          <span className="text-body-s text-ink-3">
            {sub.lessons == null ? 'Lessons not given' : `${Number(sub.lessons)} lessons`}
            {sub.prerequisites.length > 0
              ? ` · After: ${sub.prerequisites.map((p) => `Grade ${Number(p.grade)} ${p.number} ${p.name}`).join('; ')}`
              : ''}
          </span>
        </div>
        <Actions
          label={`sub-strand ${sub.number}`}
          first={first}
          last={last}
          archived={sub.isArchived}
          onUp={onUp}
          onDown={onDown}
          onEdit={onEdit}
          onArchive={onArchive}
        />
      </div>
      {sub.outcomes.length > 0 ? (
        <ol className="flex flex-col gap-1 pl-4" aria-label={`Learning outcomes of ${sub.number}`}>
          {sub.outcomes.map((o, i) => (
            <li
              key={o.id}
              className={cn(
                'flex flex-wrap items-start justify-between gap-2',
                o.isArchived && 'opacity-70'
              )}
            >
              <span className="text-body-s text-ink min-w-0 flex-1">
                {String.fromCharCode(97 + i)}) {o.text}{' '}
                {o.isArchived ? <Badge>Archived</Badge> : null}
              </span>
              <div className="flex items-center gap-1">
                <IconButton
                  label={`Move outcome ${i + 1} up`}
                  size="sm"
                  icon={<ArrowUp />}
                  disabled={i === 0}
                  onClick={() => onMoveOutcome(outcomeIds, i, -1)}
                />
                <IconButton
                  label={`Move outcome ${i + 1} down`}
                  size="sm"
                  icon={<ArrowDown />}
                  disabled={i === sub.outcomes.length - 1}
                  onClick={() => onMoveOutcome(outcomeIds, i, 1)}
                />
                <Button
                  variant="tertiary"
                  size="sm"
                  aria-label={`Change outcome ${i + 1}`}
                  onClick={() => onEditOutcome(o)}
                >
                  Change
                </Button>
                <Button
                  variant="tertiary"
                  size="sm"
                  aria-label={`${o.isArchived ? 'Restore' : 'Archive'} outcome ${i + 1}`}
                  onClick={() => onArchiveOutcome(o.id, !o.isArchived)}
                >
                  {o.isArchived ? 'Restore' : 'Archive'}
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      <div className="flex flex-wrap gap-2 pl-4">
        <Button
          variant="tertiary"
          size="sm"
          onClick={onAddOutcome}
          aria-label={`Add a learning outcome to ${sub.number}`}
        >
          Add a learning outcome
        </Button>
        <Button
          variant="tertiary"
          size="sm"
          onClick={onPrerequisites}
          aria-label={`Prerequisites of ${sub.number}`}
        >
          Prerequisites
        </Button>
      </div>
    </li>
  );
}

/** Choose which sub-strands (this subject, any grade) should come first. */
function PrerequisitesDialog({
  sub,
  subjectCode,
  onClose,
  onSaved,
}: {
  sub: SubStrandNode | null;
  subjectCode: string;
  onClose: () => void;
  onSaved: (outline: Outline | undefined) => void;
}) {
  const api = useApi();
  const [outlines, setOutlines] = useState<{ forId: string; list: Outline[] } | null>(null);
  const [chosen, setChosen] = useState<{ forId: string; ids: Set<string> } | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = sub && outlines?.forId === sub.id ? outlines.list : null;
  const selected =
    sub && chosen?.forId === sub.id
      ? chosen.ids
      : new Set(sub?.prerequisites.map((p) => p.id) ?? []);

  useEffect(() => {
    if (!sub) return;
    let cancelled = false;
    void (async () => {
      const { data: overview } = await api.fetch.GET('/api/v1/admin/curriculum');
      const grades = (overview?.grades ?? []).filter((g) =>
        g.offerings.some((o) => o.subjectCode === subjectCode)
      );
      const list: Outline[] = [];
      for (const g of grades) {
        const { data } = await api.fetch.GET(OUTLINE, {
          params: { path: { grade: Number(g.number), code: subjectCode } },
        });
        if (data) list.push(data);
      }
      if (!cancelled) setOutlines({ forId: sub.id, list });
    })().catch((e: unknown) => {
      if (!cancelled) toast.error(userMessage(e));
    });
    return () => {
      cancelled = true;
    };
  }, [api, sub, subjectCode]);

  function toggle(id: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setChosen({ forId: sub!.id, ids: next });
  }

  async function save() {
    if (!sub) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.PATCH('/api/v1/admin/curriculum/sub-strands/{id}', {
        params: { path: { id: sub.id } },
        body: {
          number: null,
          name: null,
          setLessons: false,
          lessons: null,
          archived: null,
          prerequisites: [...selected],
        },
      });
      onSaved(data);
      toast.success('Prerequisites saved.');
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={sub !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      {sub ? (
        <DialogContent
          size="lg"
          title={`Prerequisites of ${sub.number} ${sub.name}`}
          description="Sub-strands a learner should cover first. They can be in an earlier grade, but must be in the same subject."
          footer={
            <>
              <DialogClose asChild>
                <Button variant="neutral" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button onClick={() => void save()} loading={busy} disabled={!loaded}>
                Save prerequisites
              </Button>
            </>
          }
        >
          {!loaded ? (
            <div className="flex justify-center py-10" role="status" aria-live="polite">
              <Spinner />
              <span className="sr-only">Loading the subject&apos;s sub-strands</span>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {loaded.map((o) => (
                <fieldset key={String(o.grade)} className="flex flex-col">
                  <legend className="text-body-s text-ink mb-1 font-semibold">{o.gradeName}</legend>
                  {o.strands.flatMap((s) => s.subStrands).filter((x) => x.id !== sub.id).length ===
                  0 ? (
                    <p className="text-body-s text-ink-3">No other sub-strands yet.</p>
                  ) : (
                    o.strands
                      .flatMap((s) => s.subStrands)
                      .filter((x) => x.id !== sub.id)
                      .map((x) => (
                        <Checkbox
                          key={x.id}
                          label={`${x.number} ${x.name}`}
                          checked={selected.has(x.id)}
                          onCheckedChange={(on) => toggle(x.id, on === true)}
                        />
                      ))
                  )}
                </fieldset>
              ))}
            </div>
          )}
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
