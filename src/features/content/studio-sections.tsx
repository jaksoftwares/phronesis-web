'use client';

import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/choice';
import { Card, CardBody, CardHeader } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { useReferenceData } from '@/features/people/reference';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import {
  ACCESS,
  EXAM_KINDS,
  LICENCES,
  RESOURCE_TYPES,
  RESOURCE_TYPE_OPTIONS,
  isVideoType,
  studioPath,
  type AccessLevel,
  type ExamKind,
  type LicenceType,
  type Resource,
  type ResourceType,
  type StudioMode,
} from './content';

type Saved = (r: Resource | undefined) => void;

/** Runs a save, shows the result, and reports failures as toasts. Returns whether it worked. */
function useSave(onSaved: Saved) {
  const [busy, setBusy] = useState(false);
  async function save(work: () => Promise<{ data?: Resource }>, done = 'Saved.') {
    setBusy(true);
    try {
      onSaved((await work()).data);
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(userMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, save };
}

const num = (v: string) => (v.trim() === '' ? null : Number(v));

// ---------------------------------------------------------------- details

export function DetailsCard({
  mode,
  resource: r,
  editable,
  onSaved,
}: {
  mode: StudioMode;
  resource: Resource;
  editable: boolean;
  onSaved: Saved;
}) {
  const api = useApi();
  const { busy, save } = useSave(onSaved);
  const [type, setType] = useState<ResourceType>(r.type);
  const [title, setTitle] = useState(r.title);
  const [description, setDescription] = useState(r.description ?? '');
  const options = RESOURCE_TYPE_OPTIONS.filter(
    (o) => mode === 'staff' || o.value !== 'MarkingScheme'
  );
  const changed = type !== r.type || title !== r.title || description !== (r.description ?? '');

  return (
    <Card>
      <CardHeader title="Details" />
      <CardBody className="flex flex-col gap-4">
        <Field
          label="Kind of resource"
          hint={
            r.assessmentId
              ? 'An online assessment is published as this kind of resource, so it stays as it is.'
              : RESOURCE_TYPES[type].hint
          }
        >
          <Select
            options={options}
            value={type}
            onValueChange={(v) => setType(v as ResourceType)}
            disabled={!editable || r.assessmentId != null}
          />
        </Field>
        <Field label="Title" required>
          <Input
            value={title}
            maxLength={200}
            disabled={!editable}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field
          label="Description"
          optionalText="optional"
          hint="What learners will find in it. Shown on the resource's card."
        >
          <Textarea
            rows={4}
            maxLength={2000}
            value={description}
            disabled={!editable}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        {editable ? (
          <div>
            <Button
              loading={busy}
              disabled={!changed}
              onClick={() =>
                void save(() =>
                  api.fetch.PUT(studioPath(mode, '/api/v1/admin/resources/{id}'), {
                    params: { path: { id: r.id } },
                    body: { type, title: title.trim(), description: description.trim() || null },
                  })
                )
              }
            >
              Save details
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- classification

/** Where the resource sits in the curriculum (see CurriculumEditor). */
export function ClassificationCard({
  mode,
  resource: r,
  editable,
  onSaved,
}: {
  mode: StudioMode;
  resource: Resource;
  editable: boolean;
  onSaved: Saved;
}) {
  const api = useApi();
  const { busy, save } = useSave(onSaved);
  return (
    <CurriculumEditor
      classification={r.classification}
      editable={editable}
      busy={busy}
      onSave={(body) =>
        void save(() =>
          api.fetch.PUT(studioPath(mode, '/api/v1/admin/resources/{id}/classification'), {
            params: { path: { id: r.id } },
            body,
          })
        )
      }
    />
  );
}

export interface CurriculumChoice {
  grades: number[];
  subjects: string[];
  topics: string[];
  objectives: string[];
  tags: string[];
}

/**
 * Where something sits in the curriculum: grades, then the subjects those grades offer, then sub-strands and
 * learning outcomes from those subjects' outlines. Used for resources and questions; the API checks it all fits.
 */
export function CurriculumEditor({
  classification: c,
  editable,
  busy,
  onSave,
  tagsHint = 'Words learners might search for, separated by commas, e.g. revision, KCSE.',
}: {
  classification: Resource['classification'];
  editable: boolean;
  busy: boolean;
  onSave: (choice: CurriculumChoice) => void;
  tagsHint?: string;
}) {
  const api = useApi();
  const reference = useReferenceData();
  const [grades, setGrades] = useState<number[]>(c.grades.map(Number));
  const [subjects, setSubjects] = useState<string[]>(c.subjects.map((s) => s.code));
  const [topics, setTopics] = useState<string[]>(c.topics.map((t) => t.id));
  const [objectives, setObjectives] = useState<string[]>(c.objectives.map((o) => o.id));
  const [tags, setTags] = useState(c.tags.join(', '));

  const allGrades = reference.data?.grades ?? [];
  const offered = allGrades
    .filter((g) => grades.includes(Number(g.number)))
    .flatMap((g) => g.subjects);
  const subjectOptions = [...new Map(offered.map((s) => [s.code, s])).values()];
  const pairs = allGrades
    .filter((g) => grades.includes(Number(g.number)))
    .flatMap((g) =>
      g.subjects
        .filter((s) => subjects.includes(s.code))
        .map((s) => ({ grade: Number(g.number), code: s.code }))
    );
  const outlines = useQueries({
    queries: pairs.map((p) =>
      api.query.queryOptions('get', '/api/v1/curriculum/grades/{grade}/subjects/{code}', {
        params: { path: { grade: p.grade, code: p.code } },
      })
    ),
  });

  const toggle = (list: string[], set: (v: string[]) => void, id: string, on: boolean) =>
    set(on ? [...list, id] : list.filter((x) => x !== id));

  return (
    <Card>
      <CardHeader title="Curriculum" />
      <CardBody className="flex flex-col gap-5">
        {reference.isPending ? (
          <Spinner />
        ) : (
          <>
            <fieldset className="flex flex-col gap-1">
              <legend className="text-body text-ink mb-1 font-semibold">Grades</legend>
              <div className="flex flex-wrap gap-x-5">
                {allGrades.map((g) => (
                  <Checkbox
                    key={String(g.number)}
                    label={g.name}
                    checked={grades.includes(Number(g.number))}
                    disabled={!editable}
                    onCheckedChange={(on) =>
                      setGrades(
                        on === true
                          ? [...grades, Number(g.number)]
                          : grades.filter((x) => x !== Number(g.number))
                      )
                    }
                  />
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-1">
              <legend className="text-body text-ink mb-1 font-semibold">Subjects</legend>
              {subjectOptions.length === 0 ? (
                <p className="text-body-s text-ink-3">Choose a grade to see its subjects.</p>
              ) : (
                <div className="grid gap-x-5 sm:grid-cols-2">
                  {subjectOptions.map((s) => (
                    <Checkbox
                      key={s.code}
                      label={s.name}
                      checked={subjects.includes(s.code)}
                      disabled={!editable}
                      onCheckedChange={(on) => toggle(subjects, setSubjects, s.code, on === true)}
                    />
                  ))}
                </div>
              )}
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="text-body text-ink mb-1 font-semibold">
                Sub-strands and learning outcomes
              </legend>
              {pairs.length === 0 ? (
                <p className="text-body-s text-ink-3">Choose a subject to see its sub-strands.</p>
              ) : (
                outlines.map((o, i) =>
                  o.isPending ? (
                    <Spinner key={i} />
                  ) : o.data ? (
                    <div
                      key={`${pairs[i]!.grade}-${pairs[i]!.code}`}
                      className="flex flex-col gap-1"
                    >
                      <p className="text-body-s text-ink-2 font-semibold">
                        {o.data.subjectName}, {o.data.gradeName}
                      </p>
                      {o.data.strands.flatMap((s) => s.subStrands).length === 0 ? (
                        <p className="text-body-s text-ink-3">
                          No sub-strands in the curriculum yet.
                        </p>
                      ) : (
                        o.data.strands.flatMap((s) =>
                          s.subStrands.map((sub) => (
                            <div key={sub.id} className="flex flex-col">
                              <Checkbox
                                label={`${sub.number} ${sub.name}`}
                                checked={topics.includes(sub.id)}
                                disabled={!editable}
                                onCheckedChange={(on) => {
                                  toggle(topics, setTopics, sub.id, on === true);
                                  if (on !== true)
                                    setObjectives(
                                      objectives.filter(
                                        (x) => !sub.outcomes.some((oc) => oc.id === x)
                                      )
                                    );
                                }}
                              />
                              {topics.includes(sub.id) && sub.outcomes.length > 0 ? (
                                <div className="flex flex-col pl-8">
                                  {sub.outcomes.map((oc) => (
                                    <Checkbox
                                      key={oc.id}
                                      label={oc.text}
                                      checked={objectives.includes(oc.id)}
                                      disabled={!editable}
                                      onCheckedChange={(on) =>
                                        toggle(objectives, setObjectives, oc.id, on === true)
                                      }
                                    />
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          ))
                        )
                      )}
                    </div>
                  ) : null
                )
              )}
            </fieldset>
            <Field label="Tags" optionalText="optional" hint={tagsHint}>
              <Input value={tags} disabled={!editable} onChange={(e) => setTags(e.target.value)} />
            </Field>
            {editable ? (
              <div>
                <Button
                  loading={busy}
                  onClick={() =>
                    onSave({
                      grades,
                      // Only subjects the chosen grades offer.
                      subjects: subjects.filter((s) => subjectOptions.some((o) => o.code === s)),
                      topics,
                      objectives,
                      tags: tags
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                >
                  Save curriculum
                </Button>
              </div>
            ) : null}
          </>
        )}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- exam details

export function ExamCard({
  mode,
  resource: r,
  editable,
  onSaved,
}: {
  mode: StudioMode;
  resource: Resource;
  editable: boolean;
  onSaved: Saved;
}) {
  const api = useApi();
  const { busy, save } = useSave(onSaved);
  const e = r.exam;
  const [kind, setKind] = useState<ExamKind>(e?.kind ?? 'PastPaper');
  const [year, setYear] = useState(e ? String(e.year) : '');
  const [term, setTerm] = useState(e?.term != null ? String(e.term) : '');
  const [paper, setPaper] = useState(e?.paperNumber != null ? String(e.paperNumber) : '');
  const [duration, setDuration] = useState(e ? String(e.durationMinutes) : '');
  const [marks, setMarks] = useState(e ? String(e.totalMarks) : '');
  const [source, setSource] = useState(e?.source ?? '');

  return (
    <Card>
      <CardHeader title="Exam details" />
      <CardBody className="flex flex-col gap-4">
        <Field label="Kind of exam" required>
          <Select
            options={(Object.keys(EXAM_KINDS) as ExamKind[]).map((value) => ({
              value,
              label: EXAM_KINDS[value],
            }))}
            value={kind}
            disabled={!editable}
            onValueChange={(v) => setKind(v as ExamKind)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Year" required>
            <Input
              type="number"
              value={year}
              disabled={!editable}
              onChange={(ev) => setYear(ev.target.value)}
            />
          </Field>
          <Field label="Term" optionalText="optional">
            <Select
              options={[
                { value: 'none', label: 'Not given' },
                ...['1', '2', '3'].map((t) => ({ value: t, label: `Term ${t}` })),
              ]}
              value={term || 'none'}
              disabled={!editable}
              onValueChange={(v) => setTerm(v === 'none' ? '' : v)}
            />
          </Field>
          <Field label="Paper number" optionalText="optional">
            <Input
              type="number"
              value={paper}
              disabled={!editable}
              onChange={(ev) => setPaper(ev.target.value)}
            />
          </Field>
          <Field label="Duration (minutes)" required>
            <Input
              type="number"
              value={duration}
              disabled={!editable}
              onChange={(ev) => setDuration(ev.target.value)}
            />
          </Field>
          <Field label="Total marks" required>
            <Input
              type="number"
              value={marks}
              disabled={!editable}
              onChange={(ev) => setMarks(ev.target.value)}
            />
          </Field>
        </div>
        <Field
          label="Set by"
          optionalText={kind === 'Mock' || kind === 'CountyOrZonal' ? undefined : 'optional'}
          required={kind === 'Mock' || kind === 'CountyOrZonal'}
          hint="e.g. Nakuru County or Kiambu Zone."
        >
          <Input
            value={source}
            maxLength={120}
            disabled={!editable}
            onChange={(ev) => setSource(ev.target.value)}
          />
        </Field>
        {editable ? (
          <div>
            <Button
              loading={busy}
              onClick={() =>
                void save(() =>
                  api.fetch.PUT(studioPath(mode, '/api/v1/admin/resources/{id}/exam'), {
                    params: { path: { id: r.id } },
                    body: {
                      kind,
                      year: Number(year),
                      term: num(term),
                      paperNumber: num(paper),
                      durationMinutes: Number(duration),
                      totalMarks: Number(marks),
                      source: source.trim() || null,
                    },
                  })
                )
              }
            >
              Save exam details
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- publishing settings (staff)

/** Who may open it, whether it is featured, its licence and rights record, and a paper's marking scheme. */
export function PublishingCard({ resource: r, onSaved }: { resource: Resource; onSaved: Saved }) {
  const api = useApi();
  const { busy, save } = useSave(onSaved);
  const path = { params: { path: { id: r.id } } };
  const [access, setAccess] = useState<AccessLevel>(r.access.level);
  const [pages, setPages] = useState(
    r.access.previewPages != null ? String(r.access.previewPages) : ''
  );
  const [licence, setLicence] = useState<LicenceType>(r.licence.type);
  const [holder, setHolder] = useState(r.licence.rightsHolder);
  const [licenceRef, setLicenceRef] = useState(r.licence.reference ?? '');
  const [expires, setExpires] = useState(r.licence.expiresOn ?? '');
  const isScheme = r.type === 'MarkingScheme';
  const isPaper = r.type === 'PastPaper' || r.type === 'Exam';
  const schemes = api.query.useQuery(
    'get',
    '/api/v1/admin/resources',
    { params: { query: { type: 'MarkingScheme', size: 100 } } },
    { enabled: isPaper }
  );
  const editableLicence = r.status === 'Draft' || r.status === 'ChangesRequested';

  async function openEvidence() {
    try {
      const { data } = await api.fetch.GET('/api/v1/admin/resources/{id}/rights-evidence', {
        ...path,
        parseAs: 'blob',
      });
      const url = URL.createObjectURL(data as Blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  async function uploadEvidence(file: File) {
    await save(
      () =>
        api.fetch.POST('/api/v1/admin/resources/{id}/rights-evidence', {
          ...path,
          body: {} as never,
          bodySerializer: () => {
            const form = new FormData();
            form.append('file', file);
            return form;
          },
        }),
      'Evidence added.'
    );
  }

  return (
    <Card>
      <CardHeader title="Publishing" />
      <CardBody className="flex flex-col gap-6">
        <section className="flex flex-col gap-3" aria-labelledby="access-heading">
          <h3 id="access-heading" className="text-body text-ink font-semibold">
            Who can open it
          </h3>
          <Field
            label="Access"
            hint={isScheme ? 'Marking schemes are always staff only.' : ACCESS[access].hint}
          >
            <Select
              options={(Object.keys(ACCESS) as AccessLevel[]).map((value) => ({
                value,
                label: ACCESS[value].label,
              }))}
              value={access}
              disabled={isScheme || r.status === 'Archived'}
              onValueChange={(v) => setAccess(v as AccessLevel)}
            />
          </Field>
          {access === 'Premium' && !isVideoType(r.type) ? (
            <Field
              label="Preview pages"
              optionalText="optional"
              hint="Opening pages anyone may see, up to 20. Leave blank for no preview."
            >
              <Input
                type="number"
                className="w-32"
                value={pages}
                onChange={(e) => setPages(e.target.value)}
              />
            </Field>
          ) : null}
          {access === 'Premium' && isVideoType(r.type) ? (
            <p className="text-body-s text-ink-3">
              Premium videos preview through their preview clip, if they have one.
            </p>
          ) : null}
          {!isScheme && r.status !== 'Archived' ? (
            <div>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() =>
                  void save(() =>
                    api.fetch.PUT('/api/v1/admin/resources/{id}/access', {
                      ...path,
                      body: { access, previewPages: access === 'Premium' ? num(pages) : null },
                    })
                  )
                }
              >
                Save access
              </Button>
            </div>
          ) : null}
          {!isScheme && r.status !== 'Archived' ? (
            <Switch
              label="Featured in the library"
              description="Shown in the library's featured list once published."
              checked={r.featuredAt != null}
              onCheckedChange={(featured) =>
                void save(() =>
                  api.fetch.PUT('/api/v1/admin/resources/{id}/featured', {
                    ...path,
                    body: { featured },
                  })
                )
              }
            />
          ) : null}
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="rights-heading">
          <h3 id="rights-heading" className="text-body text-ink font-semibold">
            Rights
          </h3>
          <Field label="Licence" hint={LICENCES[licence].hint}>
            <Select
              options={(Object.keys(LICENCES) as LicenceType[]).map((value) => ({
                value,
                label: LICENCES[value].label,
              }))}
              value={licence}
              disabled={!editableLicence}
              onValueChange={(v) => setLicence(v as LicenceType)}
            />
          </Field>
          <Field label="Rights holder" required>
            <Input
              value={holder}
              maxLength={200}
              disabled={!editableLicence}
              onChange={(e) => setHolder(e.target.value)}
            />
          </Field>
          <Field
            label="Permission or licence"
            optionalText={
              licence === 'ThirdPartyLicence' || licence === 'OpenLicence' ? undefined : 'optional'
            }
            hint="e.g. Letter of 14 November 2026 from the publisher, or CC BY 4.0."
          >
            <Input
              value={licenceRef}
              maxLength={300}
              disabled={!editableLicence}
              onChange={(e) => setLicenceRef(e.target.value)}
            />
          </Field>
          <Field label="Licence ends" optionalText="optional">
            <Input
              type="date"
              className="w-48"
              value={expires}
              disabled={!editableLicence}
              onChange={(e) => setExpires(e.target.value)}
            />
          </Field>
          {editableLicence ? (
            <div>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() =>
                  void save(() =>
                    api.fetch.PUT('/api/v1/admin/resources/{id}/licence', {
                      ...path,
                      body: {
                        type: licence,
                        rightsHolder: holder.trim(),
                        reference: licenceRef.trim() || null,
                        expiresOn: expires || null,
                      },
                    })
                  )
                }
              >
                Save licence
              </Button>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-body-s text-ink-2">
              {r.rightsEvidence
                ? `Evidence: ${r.rightsEvidence.name}, added ${formatDate(r.rightsEvidence.uploadedAt)}.`
                : 'No evidence on file.'}
            </span>
            {r.rightsEvidence ? (
              <Button variant="tertiary" size="sm" onClick={() => void openEvidence()}>
                Open evidence
              </Button>
            ) : null}
            <label className="text-body-s text-crimson cursor-pointer font-semibold hover:underline">
              {r.rightsEvidence ? 'Replace evidence' : 'Add evidence'}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void uploadEvidence(file);
                }}
              />
            </label>
          </div>
        </section>

        {isPaper ? (
          <section className="flex flex-col gap-3" aria-labelledby="scheme-heading">
            <h3 id="scheme-heading" className="text-body text-ink font-semibold">
              Marking scheme
            </h3>
            <Field
              label="Marking scheme"
              hint="A separate marking scheme resource. It stays staff only."
            >
              <Select
                options={[
                  { value: 'none', label: 'None' },
                  ...(schemes.data?.data ?? [])
                    .filter((s) => s.status !== 'Archived')
                    .map((s) => ({ value: s.id, label: `${s.reference} ${s.title}` })),
                ]}
                value={r.markingScheme?.id ?? 'none'}
                onValueChange={(v) =>
                  void save(() =>
                    api.fetch.PUT('/api/v1/admin/resources/{id}/marking-scheme', {
                      ...path,
                      body: { markingSchemeId: v === 'none' ? null : v },
                    })
                  )
                }
              />
            </Field>
          </section>
        ) : null}
      </CardBody>
    </Card>
  );
}
