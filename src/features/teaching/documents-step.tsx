'use client';

import { CircleCheck, Circle, FileText } from 'lucide-react';
import NextLink from 'next/link';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FileUpload } from '@/components/ui/file-upload';
import { Stepper } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { serverErrors } from '@/features/people/details-forms';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate } from '@/lib/format';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_STATUS,
  DOCUMENT_TYPES,
  STEPS,
  useMyApplication,
  useStoreApplication,
  type DocumentType,
  type TeacherApplication,
  type TeacherDocument,
} from './application';
import { NotEditable } from './not-editable';

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Step 3 of the application: the documents reviewers check. */
export function DocumentsStep() {
  const application = useMyApplication();
  return (
    <>
      <PageHeader
        title="Your documents"
        description="Upload clear scans or photos. Only our academic reviewers can open them, and every time they do is recorded."
      />
      <Stepper steps={STEPS.map((s) => s.label)} current={2} className="mb-6 max-w-xl" />
      {application.isPending ? (
        <Skeleton className="h-96 w-full max-w-2xl" />
      ) : application.isError ? (
        <ErrorState error={application.error} onRetry={() => void application.refetch()} />
      ) : !application.data.isEditable ? (
        <NotEditable />
      ) : application.data.details === null ? (
        <Alert tone="info" title="Your details come first" className="max-w-2xl">
          Fill in your details, then upload your documents.{' '}
          <NextLink href={STEPS[0].href} className="text-crimson font-semibold underline">
            Go to your details
          </NextLink>
        </Alert>
      ) : (
        <Documents application={application.data} />
      )}
    </>
  );
}

function Documents({ application }: { application: TeacherApplication }) {
  const [removing, setRemoving] = useState<TeacherDocument | null>(null);
  const api = useApi();
  const store = useStoreApplication();

  async function remove(document: TeacherDocument) {
    try {
      const { data } = await api.fetch.DELETE('/api/v1/me/teacher-application/documents/{id}', {
        params: { path: { id: document.id } },
      });
      if (data) store(data);
      toast.success(`${document.fileName} removed.`);
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Card>
        <CardHeader title="What we need" />
        <CardBody>
          <ul className="flex flex-col gap-3" aria-label="Required documents">
            {application.requiredDocuments.map((r) => (
              <li key={r.type} className="flex gap-3">
                {r.provided ? (
                  <CircleCheck className="text-success mt-0.5 size-5 shrink-0" aria-hidden="true" />
                ) : (
                  <Circle className="text-ink-3 mt-0.5 size-5 shrink-0" aria-hidden="true" />
                )}
                <div className="flex flex-col">
                  <span className="text-body text-ink font-semibold">
                    {DOCUMENT_TYPES[r.type].label}
                    <span className="sr-only">
                      {r.provided ? ' (uploaded)' : ' (still needed)'}
                    </span>
                  </span>
                  <span className="text-body-s text-ink-2">{DOCUMENT_TYPES[r.type].hint}</span>
                </div>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <UploadForm application={application} />

      {application.documents.length > 0 ? (
        <Card>
          <CardHeader title="Uploaded" />
          <CardBody>
            <ul className="divide-line flex flex-col divide-y" aria-label="Uploaded documents">
              {application.documents.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 gap-3">
                    <FileText className="text-crimson mt-0.5 size-5 shrink-0" aria-hidden="true" />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-body text-ink font-semibold">
                        {DOCUMENT_TYPES[d.type].label}
                      </span>
                      <span className="text-body-s text-ink-2 break-all">
                        {d.fileName} · {sizeLabel(Number(d.sizeBytes))} · uploaded{' '}
                        {formatDate(d.uploadedAt)}
                      </span>
                      <div>
                        <StatusPill tone={DOCUMENT_STATUS[d.status].tone}>
                          {DOCUMENT_STATUS[d.status].label}
                        </StatusPill>
                      </div>
                      {d.status === 'Rejected' && d.reviewNote ? (
                        <p className="text-body-s text-ink-2">
                          <span className="text-ink font-semibold">Reason: </span>
                          {d.reviewNote} Upload a replacement, then remove this one.
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {d.status !== 'Accepted' ? (
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => setRemoving(d)}
                      aria-label={`Remove ${d.fileName}`}
                    >
                      Remove
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <NextLink href={STEPS[3].href} className={buttonVariants()}>
          Continue to review
        </NextLink>
        <NextLink href={STEPS[1].href} className={buttonVariants({ variant: 'tertiary' })}>
          Back to what you teach
        </NextLink>
      </div>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this document?"
        description={
          removing
            ? `${removing.fileName} will be taken off your application and deleted.`
            : undefined
        }
        confirmLabel="Remove document"
        tone="destructive"
        onConfirm={() => (removing ? remove(removing) : undefined)}
      />
    </div>
  );
}

function UploadForm({ application }: { application: TeacherApplication }) {
  const api = useApi();
  const store = useStoreApplication();
  const firstMissing = application.requiredDocuments.find((r) => !r.provided)?.type;
  const [type, setType] = useState<string>(firstMissing ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ type?: string; file?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!type) found.type = 'Choose what kind of document this is.';
    if (!file) found.file = errors.file ?? 'Choose a file to upload.';
    setErrors(found);
    if (found.type || found.file || !file) return;

    setBusy(true);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/teacher-application/documents', {
        body: { type: type as DocumentType, file: file as unknown as string },
        bodySerializer: (body) => {
          const form = new FormData();
          form.append('type', body.type);
          form.append('file', file, file.name);
          return form;
        },
      });
      if (data) {
        store(data);
        const next = data.requiredDocuments.find((r) => !r.provided)?.type;
        setType(next ?? '');
      }
      toast.success(`${file.name} uploaded.`);
      setFile(null);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setErrors({ type: fields.type, file: fields.file ?? message ?? undefined });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Upload a document"
        description="PDF, JPG or PNG, up to 10 MB each. Upload each document separately."
      />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <Field label="Kind of document" error={errors.type} required className="max-w-sm">
            <Select
              options={(Object.keys(DOCUMENT_TYPES) as DocumentType[]).map((t) => ({
                value: t,
                label: DOCUMENT_TYPES[t].label,
              }))}
              value={type}
              onValueChange={setType}
              placeholder="Choose…"
            />
          </Field>
          <Field label="File" error={errors.file} required>
            <FileUpload
              accept={DOCUMENT_ACCEPT}
              maxBytes={DOCUMENT_MAX_BYTES}
              value={file}
              onValueChange={(f) => {
                setFile(f);
                setErrors((e) => ({ ...e, file: undefined }));
              }}
              onReject={(message) => setErrors((e) => ({ ...e, file: message }))}
              disabled={busy}
            />
          </Field>
          <div>
            <Button type="submit" loading={busy}>
              Upload
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
