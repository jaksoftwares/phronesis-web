'use client';

import { Download } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import {
  Alert,
  Badge,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FileUpload } from '@/components/ui/file-upload';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { serverErrors, todayInKenya, type Errors } from '@/features/people/details-forms';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime } from '@/lib/format';

type Preview = components['schemas']['ImportPreview'];
type Version = components['schemas']['CurriculumVersionItem'];

const ACTIONS: readonly { action: string; label: string; tone: Tone }[] = [
  { action: 'Added', label: 'Added', tone: 'success' },
  { action: 'Changed', label: 'Changed', tone: 'info' },
  { action: 'Restored', label: 'Restored', tone: 'gold' },
  { action: 'Archived', label: 'Archived', tone: 'warning' },
];

/** Staff Console → Curriculum → Import and export: the spreadsheet, previewed before anything changes. */
export function CurriculumImport() {
  const api = useApi();
  const versions = api.query.useQuery('get', '/api/v1/admin/curriculum/versions');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [checking, setChecking] = useState(false);

  async function download(kind: 'template' | 'export') {
    try {
      const { data, response } = await api.fetch.GET(
        kind === 'template'
          ? '/api/v1/admin/curriculum/spreadsheet/template'
          : '/api/v1/admin/curriculum/spreadsheet/export',
        { parseAs: 'blob' }
      );
      const name =
        /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(
          response.headers.get('content-disposition') ?? ''
        )?.[1] ?? `phronesis-curriculum-${kind}.xlsx`;
      const url = URL.createObjectURL(data as Blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = decodeURIComponent(name);
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  async function check(event: FormEvent) {
    event.preventDefault();
    if (!file) return setFileError('Choose the spreadsheet to import.');
    setFileError(null);
    setChecking(true);
    try {
      const { data } = await api.fetch.POST('/api/v1/admin/curriculum/import/preview', {
        body: { file: file as unknown as string },
        bodySerializer: () => {
          const form = new FormData();
          form.append('file', file, file.name);
          return form;
        },
      });
      setPreview(data ?? null);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setFileError(fields.file ?? message);
      setPreview(null);
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[{ label: 'Curriculum', href: '/staff/curriculum' }, { label: 'Import and export' }]}
      />
      <PageHeader
        title="Import and export"
        description="Edit the curriculum in a spreadsheet: start from the template or from an export, then import it. You see every change before anything is saved."
        actions={
          <>
            <Button
              variant="secondary"
              leadingIcon={<Download aria-hidden="true" />}
              onClick={() => void download('template')}
            >
              Template
            </Button>
            <Button
              variant="secondary"
              leadingIcon={<Download aria-hidden="true" />}
              onClick={() => void download('export')}
            >
              Current curriculum
            </Button>
          </>
        }
      />
      <div className="flex max-w-4xl flex-col gap-6">
        <Card>
          <CardHeader
            title="1. Check the file"
            description="Excel (.xlsx), up to 5 MB. Each grade and subject in the file replaces that outline; others are left alone."
          />
          <CardBody>
            <form onSubmit={check} noValidate className="flex flex-col gap-4">
              <Field label="Spreadsheet" error={fileError} required>
                <FileUpload
                  accept={['.xlsx']}
                  maxBytes={5 * 1024 * 1024}
                  value={file}
                  onValueChange={(f) => {
                    setFile(f);
                    setPreview(null);
                    setFileError(null);
                  }}
                  onReject={setFileError}
                  disabled={checking}
                />
              </Field>
              <div>
                <Button type="submit" loading={checking}>
                  Check the file
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        {preview && file ? (
          <PreviewCard
            preview={preview}
            file={file}
            onApplied={() => {
              setPreview(null);
              setFile(null);
              void versions.refetch();
            }}
          />
        ) : null}

        <Card>
          <CardHeader
            title="Versions"
            description="Each import is recorded with who approved its content."
          />
          <CardBody>
            {versions.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : versions.isError ? (
              <ErrorState error={versions.error} onRetry={() => void versions.refetch()} />
            ) : versions.data.length === 0 ? (
              <EmptyState title="No imports yet">The first import becomes version 1.</EmptyState>
            ) : (
              <ol className="divide-line flex flex-col divide-y" aria-label="Curriculum versions">
                {versions.data.map((v) => (
                  <VersionRow key={String(v.number)} version={v} />
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function VersionRow({ version: v }: { version: Version }) {
  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <span className="text-body text-ink font-semibold">
        Version {Number(v.number)} · {v.fileName}
      </span>
      <span className="text-body-s text-ink-2">
        Approved by {v.approvedBy} on {formatDate(v.approvedOn)} · imported by {v.importedBy},{' '}
        {formatDateTime(v.importedAt)}
      </span>
      <span className="text-body-s text-ink-3">
        {Number(v.added)} added · {Number(v.changed)} changed · {Number(v.archived)} archived
      </span>
      {v.notes ? <p className="text-body-s text-ink-2">{v.notes}</p> : null}
    </li>
  );
}

function PreviewCard({
  preview,
  file,
  onApplied,
}: {
  preview: Preview;
  file: File;
  onApplied: () => void;
}) {
  const problems = preview.problems;
  const nothing = problems.length === 0 && preview.changes.length === 0;

  return (
    <Card>
      <CardHeader
        title="2. What it would change"
        description={`${preview.fileName}: ${Number(preview.rows)} rows. Nothing has been saved yet.`}
      />
      <CardBody className="flex flex-col gap-5">
        {problems.length > 0 ? (
          <Alert
            tone="danger"
            title={`${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} to correct in the spreadsheet`}
          >
            <ul className="mt-1 flex flex-col gap-1" aria-label="Problems">
              {problems.map((p, i) => (
                <li key={`${p.row}-${p.column}-${i}`}>
                  {Number(p.row) > 0 ? <strong>Row {Number(p.row)}</strong> : null}
                  {Number(p.row) > 0 && p.column ? ` · ${p.column}` : ''}
                  {Number(p.row) > 0 ? ': ' : ''}
                  {p.message}
                </li>
              ))}
            </ul>
          </Alert>
        ) : nothing ? (
          <Alert tone="info" title="No changes">
            The file matches the curriculum already.
          </Alert>
        ) : (
          <>
            <p className="text-body text-ink">
              <strong>{Number(preview.added)}</strong> to add,{' '}
              <strong>{Number(preview.changed)}</strong> to change or restore,{' '}
              <strong>{Number(preview.archived)}</strong> to archive.
            </p>
            {ACTIONS.map(({ action, label, tone }) => {
              const items = preview.changes.filter((c) => c.action === action);
              if (items.length === 0) return null;
              return (
                <details key={action} open={action !== 'Added' || items.length <= 20}>
                  <summary className="text-body text-ink cursor-pointer font-semibold">
                    <Badge tone={tone}>{label}</Badge> {items.length}
                  </summary>
                  <ul
                    className="text-body-s text-ink-2 mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto pl-2"
                    aria-label={label}
                  >
                    {items.map((c, i) => (
                      <li key={`${c.what}-${i}`}>
                        {c.what}
                        {c.detail ? <span className="text-ink-3"> ({c.detail})</span> : null}
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })}
            <ApplyForm preview={preview} file={file} onApplied={onApplied} />
          </>
        )}
      </CardBody>
    </Card>
  );
}

function ApplyForm({
  preview,
  file,
  onApplied,
}: {
  preview: Preview;
  file: File;
  onApplied: () => void;
}) {
  const api = useApi();
  const [approvedBy, setApprovedBy] = useState('');
  const [approvedOn, setApprovedOn] = useState(todayInKenya());
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function apply(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!approvedBy.trim())
      found.approvedBy = 'Name the person at Phronesis who approved this content.';
    if (!approvedOn) found.approvedOn = 'Give the date it was approved.';
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.POST('/api/v1/admin/curriculum/import/apply', {
        body: {
          file: file as unknown as string,
          fingerprint: preview.fingerprint,
          approvedBy: approvedBy.trim(),
          approvedOn,
          notes: notes.trim() || undefined,
        },
        bodySerializer: () => {
          const form = new FormData();
          form.append('file', file, file.name);
          form.append('fingerprint', preview.fingerprint);
          form.append('approvedBy', approvedBy.trim());
          form.append('approvedOn', approvedOn);
          if (notes.trim()) form.append('notes', notes.trim());
          return form;
        },
      });
      toast.success(`Applied as version ${Number(data?.number)}.`);
      onApplied();
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setErrors(fields);
      setFormError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={apply} noValidate className="border-line flex flex-col gap-4 border-t pt-5">
      <h3 className="text-h4 text-ink font-semibold">3. Apply it</h3>
      {formError ? (
        <Alert tone="danger" title="Not applied">
          {formError}
        </Alert>
      ) : null}
      <Field
        label="Approved by"
        hint="The person at Phronesis who checked and approved this content, e.g. Head of Academics."
        error={errors.approvedBy}
        required
      >
        <Input value={approvedBy} maxLength={120} onChange={(e) => setApprovedBy(e.target.value)} />
      </Field>
      <Field label="Approved on" error={errors.approvedOn} required className="max-w-xs">
        <Input
          type="date"
          value={approvedOn}
          max={todayInKenya()}
          onChange={(e) => setApprovedOn(e.target.value)}
        />
      </Field>
      <Field label="Notes" optionalText="optional" error={errors.notes}>
        <Textarea
          rows={2}
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <div>
        <Button type="submit" loading={busy}>
          Apply these changes
        </Button>
      </div>
    </form>
  );
}
