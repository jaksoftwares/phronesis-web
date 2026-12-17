'use client';

import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { NewAssessmentDialog } from '@/features/assessments/assessment-builder';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { useSession } from '@/lib/session/session-provider';
import { formatDate } from '@/lib/format';
import {
  RESOURCE_TYPES,
  RESOURCE_TYPE_OPTIONS,
  STATUS,
  studioHref,
  studioPath,
  type ResourceStatus,
  type ResourceSummary,
  type ResourceType,
  type StudioMode,
} from './content';

const ANY = 'any';

const STATUS_FILTER: readonly { value: ResourceStatus | typeof ANY; label: string }[] = [
  { value: ANY, label: 'Any status' },
  ...(Object.keys(STATUS) as ResourceStatus[]).map((value) => ({
    value,
    label: STATUS[value].label,
  })),
];

/** Staff Console → Content, or Teacher Arena → My resources: the resources you can work on. */
export function ResourcesList({ mode }: { mode: StudioMode }) {
  const api = useApi();
  const { session } = useSession();
  const [status, setStatus] = useState<ResourceStatus | typeof ANY>(ANY);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [creatingAssessment, setCreatingAssessment] = useState(false);
  const assessments = useEnabledFeatures().has('assessments');
  const chosenStatus = status === ANY ? undefined : status;

  const staffList = api.query.useQuery(
    'get',
    '/api/v1/admin/resources',
    { params: { query: { status: chosenStatus, search: query || undefined, page, size: 20 } } },
    { enabled: mode === 'staff' }
  );
  const mineList = api.query.useQuery(
    'get',
    '/api/v1/me/resources',
    { params: { query: { status: chosenStatus, page, size: 20 } } },
    { enabled: mode === 'teacher' }
  );
  const list = mode === 'staff' ? staffList : mineList;
  const pagination = list.data?.meta.pagination;

  const columns: readonly Column<ResourceSummary>[] = [
    {
      key: 'title',
      header: 'Resource',
      cell: (r) => (
        <div className="flex flex-col">
          <NextLink
            href={studioHref(mode, r.id)}
            className="text-crimson font-semibold hover:underline"
          >
            {r.title}
          </NextLink>
          <span className="text-body-s text-ink-3">
            {r.reference} · {RESOURCE_TYPES[r.type].label}
            {mode === 'teacher' && r.author.id !== session?.user.id
              ? ` · led by ${r.author.name}`
              : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'grades',
      header: 'Grades',
      cell: (r) => (r.grades.length ? r.grades.map((g) => `Grade ${Number(g)}`).join(', ') : '–'),
    },
    ...(mode === 'staff'
      ? [{ key: 'author', header: 'Author', cell: (r: ResourceSummary) => r.author.name }]
      : []),
    {
      key: 'status',
      header: 'Status',
      cell: (r) => <StatusPill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusPill>,
    },
    { key: 'updated', header: 'Changed', cell: (r) => formatDate(r.updatedAt) },
  ];

  return (
    <>
      <PageHeader
        title={mode === 'staff' ? 'Content' : 'My resources'}
        description={
          mode === 'staff'
            ? 'Write, classify and publish learning resources. Everything is reviewed before learners see it, and every change is recorded.'
            : 'Write learning resources for Phronesis learners. Each one is reviewed before it is published.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {assessments ? (
              <Button variant="secondary" onClick={() => setCreatingAssessment(true)}>
                New online assessment
              </Button>
            ) : null}
            <Button onClick={() => setCreating(true)}>New resource</Button>
          </div>
        }
      />
      <div className="mb-5 flex flex-wrap items-end gap-4">
        {mode === 'staff' ? (
          <form
            className="flex items-end gap-2"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(search.trim());
              setPage(1);
            }}
          >
            <Field label="Search titles or references" className="w-72">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Fractions or R000042"
              />
            </Field>
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>
        ) : null}
        <Field label="Status" className="w-56">
          <Select
            options={STATUS_FILTER}
            value={status}
            onValueChange={(v) => {
              setStatus(v as ResourceStatus | typeof ANY);
              setPage(1);
            }}
          />
        </Field>
      </div>
      <DataTable
        caption={mode === 'staff' ? 'Resources' : 'Your resources'}
        captionHidden
        columns={columns}
        rows={list.data?.data}
        rowKey={(r) => r.id}
        loading={list.isPending}
        error={list.isError ? list.error : undefined}
        onRetry={() => void list.refetch()}
        empty={
          <EmptyState title={query || chosenStatus ? 'Nothing matches' : 'No resources yet'}>
            {query || chosenStatus
              ? 'Try another search or status.'
              : 'Start one with "New resource".'}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="resources"
            />
          ) : null
        }
      />
      <NewResourceDialog mode={mode} open={creating} onClose={() => setCreating(false)} />
      <NewAssessmentDialog
        mode={mode}
        open={creatingAssessment}
        onClose={() => setCreatingAssessment(false)}
      />
    </>
  );
}

function NewResourceDialog({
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
  const [type, setType] = useState<ResourceType>('Notes');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = RESOURCE_TYPE_OPTIONS.filter(
    (o) => mode === 'staff' || o.value !== 'MarkingScheme'
  );

  async function create() {
    if (!title.trim()) {
      setError('Enter a title.');
      return;
    }

    setBusy(true);
    try {
      const { data } = await api.fetch.POST(studioPath(mode, '/api/v1/admin/resources'), {
        body: { type, title: title.trim(), description: description.trim() || null },
      });
      toast.success('Draft started.');
      router.push(studioHref(mode, data!.id));
    } catch (e) {
      toast.error(userMessage(e));
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        title="New resource"
        description="It starts as a draft only you and content staff can see."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={() => void create()} loading={busy}>
              Start draft
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Kind of resource" hint={RESOURCE_TYPES[type].hint} required>
            <Select
              options={options}
              value={type}
              onValueChange={(v) => setType(v as ResourceType)}
            />
          </Field>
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
