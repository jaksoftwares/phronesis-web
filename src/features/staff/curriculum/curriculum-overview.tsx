'use client';

import { useQueryClient } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, buttonVariants } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { ItemDialog, type ItemField, type ItemValues } from './item-dialog';

type Overview = components['schemas']['CurriculumOverview'];
type Kind = 'levels' | 'grades' | 'subjects';

const OVERVIEW = '/api/v1/admin/curriculum';

function useStoreOverview() {
  const api = useApi();
  const queryClient = useQueryClient();
  return (data: Overview | undefined) => {
    if (data) queryClient.setQueryData(api.query.queryOptions('get', OVERVIEW).queryKey, data);
  };
}

const NAME: ItemField = { name: 'name', label: 'Name', required: true };
const CODE: ItemField = {
  name: 'code',
  label: 'Code',
  required: true,
  narrow: true,
  hint: 'Lower-case letters, digits and underscores, e.g. integrated_science. It never changes.',
};

interface Editing {
  title: string;
  fields: readonly ItemField[];
  initial?: ItemValues;
  submitLabel: string;
  run: (values: ItemValues) => Promise<Overview | undefined>;
}

/** Staff Console → Curriculum: grades, the subjects each offers, and the levels they sit in. */
export function CurriculumOverview() {
  const api = useApi();
  const overview = api.query.useQuery('get', OVERVIEW);
  const store = useStoreOverview();
  const [grade, setGrade] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);

  if (overview.isPending) return <Skeleton className="h-96 w-full" />;
  if (overview.isError)
    return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  const data = overview.data;
  const selected = data.grades.find((g) => String(g.number) === grade) ?? data.grades[0];

  async function update(kind: Kind, key: string, body: { name?: string; archived?: boolean }) {
    try {
      const { data: next } = await api.fetch.PATCH('/api/v1/admin/curriculum/{kind}/{key}', {
        params: { path: { kind, key } },
        body: { name: body.name ?? null, archived: body.archived ?? null },
      });
      store(next);
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  async function offer(subject: string, offered: boolean) {
    if (!selected) return;
    try {
      const { data: next } = await api.fetch.PUT(
        '/api/v1/admin/curriculum/grades/{grade}/subjects/{code}',
        { params: { path: { grade: Number(selected.number), code: subject } }, body: { offered } }
      );
      store(next);
      toast.success(
        offered
          ? `${selected.name} now offers it.`
          : `${selected.name} no longer offers it. Learners who chose it keep it.`
      );
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  const rename = (kind: Kind, key: string, current: string, what: string) =>
    setEditing({
      title: `Rename ${what}`,
      fields: [NAME],
      initial: { name: current },
      submitLabel: 'Save',
      run: async (v) =>
        (
          await api.fetch.PATCH('/api/v1/admin/curriculum/{kind}/{key}', {
            params: { path: { kind, key } },
            body: { name: v.name!, archived: null },
          })
        ).data,
    });

  return (
    <>
      <PageHeader
        title="Curriculum"
        description="Grades, the subjects each grade offers, and their strands, sub-strands and learning outcomes. Nothing is deleted: archived items stay for the records that use them. Every change is recorded."
        actions={
          <>
            <NextLink
              href="/staff/curriculum/import"
              className={buttonVariants({ variant: 'secondary' })}
            >
              Import and export
            </NextLink>
            <Button
              variant="secondary"
              onClick={() =>
                setEditing({
                  title: 'Add a subject',
                  fields: [NAME, CODE],
                  submitLabel: 'Add subject',
                  run: async (v) =>
                    (
                      await api.fetch.POST('/api/v1/admin/curriculum/subjects', {
                        body: { code: v.code!.trim(), name: v.name! },
                      })
                    ).data,
                })
              }
            >
              Add a subject
            </Button>
          </>
        }
      />

      <div className="flex max-w-5xl flex-col gap-6">
        {selected ? (
          <Card>
            <CardHeader
              title="Subjects by grade"
              description="Switch a subject on to offer it in the grade, then edit its outline."
            />
            <CardBody className="flex flex-col gap-4">
              <Field label="Grade" className="max-w-xs">
                <Select
                  options={data.grades.map((g) => ({
                    value: String(g.number),
                    label: g.isArchived ? `${g.name} (archived)` : g.name,
                  }))}
                  value={String(selected.number)}
                  onValueChange={setGrade}
                />
              </Field>
              <ul
                className="divide-line flex flex-col divide-y"
                aria-label={`Subjects in ${selected.name}`}
              >
                {data.subjects
                  .filter(
                    (s) => !s.isArchived || selected.offerings.some((o) => o.subjectCode === s.code)
                  )
                  .map((s) => {
                    const offering = selected.offerings.find((o) => o.subjectCode === s.code);
                    const offered = offering !== undefined && !offering.isArchived;
                    return (
                      <li
                        key={s.code}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 flex-col">
                          <span className="text-body text-ink font-semibold">
                            {s.name}{' '}
                            {s.isArchived ? <Badge tone="neutral">Archived subject</Badge> : null}
                          </span>
                          <span className="text-body-s text-ink-3">
                            {offering
                              ? `${Number(offering.strands)} ${Number(offering.strands) === 1 ? 'strand' : 'strands'}`
                              : 'Not offered'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          {offering ? (
                            <NextLink
                              href={`/staff/curriculum/${selected.number}/${s.code}`}
                              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                              aria-label={`Edit the ${s.name} outline for ${selected.name}`}
                            >
                              Edit outline
                            </NextLink>
                          ) : null}
                          <Switch
                            label={
                              <span className="sr-only">{`Offer ${s.name} in ${selected.name}`}</span>
                            }
                            checked={offered}
                            disabled={s.isArchived}
                            onCheckedChange={(on) => void offer(s.code, on)}
                          />
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </CardBody>
          </Card>
        ) : null}

        <Card>
          <CardHeader
            title="Subjects"
            description="Names learners and teachers see. Codes never change."
          />
          <CardBody>
            <ul className="divide-line flex flex-col divide-y" aria-label="All subjects">
              {data.subjects.map((s) => (
                <li key={s.code} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-body text-ink font-semibold">
                      {s.name} {s.isArchived ? <Badge>Archived</Badge> : null}
                    </span>
                    <span className="text-body-s text-ink-3 font-mono">{s.code}</span>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="tertiary"
                      size="sm"
                      aria-label={`Rename ${s.name}`}
                      onClick={() => rename('subjects', s.code, s.name, 'subject')}
                    >
                      Rename
                    </Button>
                    <Button
                      variant="tertiary"
                      size="sm"
                      aria-label={`${s.isArchived ? 'Restore' : 'Archive'} ${s.name}`}
                      onClick={() => void update('subjects', s.code, { archived: !s.isArchived })}
                    >
                      {s.isArchived ? 'Restore' : 'Archive'}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="School levels and grades"
            action={
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="tertiary"
                  size="sm"
                  onClick={() =>
                    setEditing({
                      title: 'Add a school level',
                      fields: [NAME, CODE],
                      submitLabel: 'Add level',
                      run: async (v) =>
                        (
                          await api.fetch.POST('/api/v1/admin/curriculum/levels', {
                            body: { code: v.code!.trim(), name: v.name! },
                          })
                        ).data,
                    })
                  }
                >
                  Add a level
                </Button>
                <Button
                  variant="tertiary"
                  size="sm"
                  onClick={() =>
                    setEditing({
                      title: 'Add a grade',
                      fields: [
                        {
                          name: 'number',
                          label: 'Grade number',
                          kind: 'number',
                          required: true,
                          narrow: true,
                        },
                        NAME,
                        {
                          name: 'level',
                          label: 'School level code',
                          required: true,
                          narrow: true,
                          hint: `One of: ${data.levels.map((l) => l.code).join(', ')}`,
                        },
                      ],
                      submitLabel: 'Add grade',
                      run: async (v) =>
                        (
                          await api.fetch.POST('/api/v1/admin/curriculum/grades', {
                            body: {
                              number: Number(v.number),
                              name: v.name!,
                              levelCode: v.level!.trim(),
                            },
                          })
                        ).data,
                    })
                  }
                >
                  Add a grade
                </Button>
              </div>
            }
          />
          <CardBody className="flex flex-col gap-5">
            {data.levels.map((level) => (
              <section key={level.code} aria-label={level.name} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-h4 text-ink font-semibold">
                    {level.name} {level.isArchived ? <Badge>Archived</Badge> : null}
                  </h3>
                  <div className="flex gap-2">
                    <Button
                      variant="tertiary"
                      size="sm"
                      aria-label={`Rename ${level.name}`}
                      onClick={() => rename('levels', level.code, level.name, 'school level')}
                    >
                      Rename
                    </Button>
                    <Button
                      variant="tertiary"
                      size="sm"
                      aria-label={`${level.isArchived ? 'Restore' : 'Archive'} ${level.name}`}
                      onClick={() =>
                        void update('levels', level.code, { archived: !level.isArchived })
                      }
                    >
                      {level.isArchived ? 'Restore' : 'Archive'}
                    </Button>
                  </div>
                </div>
                <ul className="flex flex-col" aria-label={`Grades in ${level.name}`}>
                  {data.grades
                    .filter((g) => g.levelCode === level.code)
                    .map((g) => (
                      <li
                        key={String(g.number)}
                        className="flex flex-wrap items-center justify-between gap-2 py-1 pl-4"
                      >
                        <span className="text-body text-ink">
                          {g.name} {g.isArchived ? <Badge>Archived</Badge> : null}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            variant="tertiary"
                            size="sm"
                            aria-label={`Rename ${g.name}`}
                            onClick={() => rename('grades', String(g.number), g.name, 'grade')}
                          >
                            Rename
                          </Button>
                          <Button
                            variant="tertiary"
                            size="sm"
                            aria-label={`${g.isArchived ? 'Restore' : 'Archive'} ${g.name}`}
                            onClick={() =>
                              void update('grades', String(g.number), { archived: !g.isArchived })
                            }
                          >
                            {g.isArchived ? 'Restore' : 'Archive'}
                          </Button>
                        </div>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </CardBody>
        </Card>
      </div>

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
    </>
  );
}
