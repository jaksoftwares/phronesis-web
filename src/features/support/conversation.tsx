'use client';

import { Paperclip } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FileUpload } from '@/components/ui/file-upload';
import { Textarea } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  FILE_TYPES,
  MAX_FILE_BYTES,
  MAX_FILES,
  type TicketAttachment,
  type TicketMessage,
} from './support';

/** Multipart body for a request or a message. */
export function ticketForm(fields: Record<string, string>, files: readonly File[]): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  for (const file of files) form.append('files', file);
  return form;
}

/** Up to three files, added one at a time. */
export function FilePicker({
  files,
  onChange,
  disabled,
  error,
}: {
  files: readonly File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  error?: string;
}) {
  const [rejected, setRejected] = useState<string | null>(null);
  const shared = {
    accept: FILE_TYPES,
    maxBytes: MAX_FILE_BYTES,
    disabled,
    onReject: setRejected,
  };
  return (
    <div className="flex flex-col gap-2">
      {files.map((file, i) => (
        <FileUpload
          key={`${file.name}-${i}`}
          {...shared}
          value={file}
          onValueChange={() => onChange(files.filter((_, at) => at !== i))}
        />
      ))}
      {files.length < MAX_FILES ? (
        <Field
          label={files.length === 0 ? 'Add a file' : 'Add another file'}
          optionalText="optional"
          hint={`A screenshot or document can help. Up to ${MAX_FILES} files.`}
          error={rejected ?? error}
        >
          <FileUpload
            {...shared}
            value={null}
            onValueChange={(file) => {
              setRejected(null);
              if (file) onChange([...files, file]);
            }}
          />
        </Field>
      ) : null}
    </div>
  );
}

/** A request's messages, oldest first. */
export function Thread({
  messages,
  load,
}: {
  messages: readonly TicketMessage[];
  /** Fetches one attachment with the person's session. */
  load: (attachment: TicketAttachment) => Promise<Blob>;
}) {
  async function save(attachment: TicketAttachment) {
    try {
      const url = URL.createObjectURL(await load(attachment));
      const a = document.createElement('a');
      a.href = url;
      a.download = attachment.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  return (
    <ol aria-label="Conversation" className="flex flex-col gap-4">
      {messages.map((m) => (
        <li
          key={m.id}
          className={cn(
            'border-line flex flex-col gap-2 rounded-lg border px-5 py-4',
            m.byStaff ? 'bg-parchment-2' : 'bg-paper',
            m.internal && 'border-line-strong border-dashed'
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-body text-ink font-semibold">{m.authorName}</span>
            {m.internal ? (
              <Badge tone="warning">Internal note</Badge>
            ) : m.byStaff ? (
              <Badge tone="brand">Help desk</Badge>
            ) : null}
            <span className="text-caption text-ink-2">{formatDateTime(m.createdAt)}</span>
          </div>
          <p className="text-body text-ink break-words whitespace-pre-line">{m.body}</p>
          {m.attachments.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {m.attachments.map((a) => (
                <li key={a.id}>
                  <Button
                    size="sm"
                    variant="neutral"
                    leadingIcon={<Paperclip aria-hidden="true" />}
                    onClick={() => void save(a)}
                  >
                    {a.fileName}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** Writes a message with files. Clears only once `send` succeeds, so nothing typed is lost. */
export function Composer({
  label,
  hint,
  submitLabel,
  send,
  children,
}: {
  label: string;
  hint?: string;
  submitLabel: string;
  send: (body: string, files: readonly File[]) => Promise<void>;
  children?: ReactNode;
}) {
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await send(body.trim(), files);
      setBody('');
      setFiles([]);
    } catch (e) {
      if (isApiError(e)) setErrors(e.fieldErrors);
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
      {children}
      <Field label={label} hint={hint} required error={errors.body?.[0]}>
        <Textarea
          rows={5}
          maxLength={5000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </Field>
      <FilePicker files={files} onChange={setFiles} disabled={busy} error={errors.files?.[0]} />
      <div>
        <Button type="submit" loading={busy} disabled={!body.trim()}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
