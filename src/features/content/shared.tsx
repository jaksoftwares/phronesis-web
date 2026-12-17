'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Badge } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate, formatDateTime } from '@/lib/format';
import { VERSION_STATUS, type FileLink, type Resource } from './content';

const FILE_ROUTE = '/api/v1/files/resources/';
const PURCHASE_ROUTE = '/api/v1/files/purchases/';

/** The file behind a link: a library file, or a personalised copy of a paper bought from the store. */
async function fetchFile(api: ReturnType<typeof useApi>, link: FileLink): Promise<Blob> {
  if (link.url.startsWith(PURCHASE_ROUTE)) {
    const { data } = await api.fetch.GET('/api/v1/files/purchases/{token}', {
      params: { path: { token: link.url.slice(PURCHASE_ROUTE.length) } },
      parseAs: 'blob',
    });
    return data as Blob;
  }
  const { data } = await api.fetch.GET('/api/v1/files/resources/{token}', {
    params: { path: { token: link.url.slice(FILE_ROUTE.length) } },
    parseAs: 'blob',
  });
  return data as Blob;
}

/** Downloads a file behind a link: fetched with the session, then saved under <paramref name="fileName" />. */
export async function saveFile(api: ReturnType<typeof useApi>, link: FileLink, fileName: string) {
  const url = URL.createObjectURL(await fetchFile(api, link));
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

/**
 * Shows a resource's document or video through a short-lived link from <paramref name="load" />. A document
 * arrives as a watermarked copy kept only in memory (a blob: URL revoked when the viewer goes); a video plays
 * in the video service's player.
 */
export function FileView({
  load,
  viewKey,
  title,
  className,
}: {
  load: () => Promise<FileLink | undefined>;
  /** Changes when a different file should be shown. */
  viewKey: string;
  title: string;
  className?: string;
}) {
  const api = useApi();
  const [shown, setShown] = useState<{
    for: string;
    link?: FileLink;
    url?: string;
    error?: string;
  } | null>(null);
  const current = shown?.for === viewKey ? shown : null;

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    void (async () => {
      const link = await load();
      if (!link || cancelled) return;
      if (link.format === 'Video') {
        setShown({ for: viewKey, link, url: link.url });
        return;
      }

      const data = await fetchFile(api, link);
      if (cancelled) return;
      objectUrl = URL.createObjectURL(data);
      setShown({ for: viewKey, link, url: objectUrl });
    })().catch((e: unknown) => {
      if (!cancelled) setShown({ for: viewKey, error: userMessage(e) });
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // `load` is recreated on every render; the file shown changes only with viewKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, viewKey]);

  if (current?.error)
    return (
      <Alert tone="danger" title="It couldn't be opened">
        {current.error}
      </Alert>
    );
  if (!current?.url)
    return (
      <div className="flex justify-center py-16" role="status" aria-live="polite">
        <Spinner />
        <span className="sr-only">Opening</span>
      </div>
    );
  if (current.link?.format === 'Video')
    return (
      <div className={`relative aspect-video w-full ${className ?? ''}`}>
        <iframe
          src={current.url}
          title={title}
          className="absolute inset-0 h-full w-full rounded-md"
          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <iframe
        src={current.url}
        title={title}
        className={`border-line h-[70vh] w-full rounded-md border ${className ?? ''}`}
      />
      {current.link?.mode === 'Download' ? (
        <a
          href={current.url}
          download={`${title}.pdf`}
          className="text-body text-crimson font-semibold hover:underline"
        >
          Download the worksheet
        </a>
      ) : null}
    </div>
  );
}

/** Every version of a resource with its state, newest first. */
export function VersionsList({ resource: r }: { resource: Resource }) {
  return (
    <ol className="flex flex-col gap-2" aria-label="Versions">
      {[...r.versions].reverse().map((v) => (
        <li
          key={String(v.number)}
          className="text-body-s flex flex-wrap items-baseline gap-x-3 gap-y-1"
        >
          <span className="text-ink font-semibold">Version {Number(v.number)}</span>
          <Badge>{VERSION_STATUS[v.status]}</Badge>
          {v.changeNote ? <span className="text-ink-2">{v.changeNote}</span> : null}
          <span className="text-ink-3">
            {v.publishedAt
              ? `Published ${formatDate(v.publishedAt)}`
              : v.decidedAt
                ? `Decided ${formatDate(v.decidedAt)}`
                : v.submittedAt
                  ? `Sent ${formatDate(v.submittedAt)}`
                  : `Started ${formatDate(v.createdAt)}`}
            {v.reviewer ? ` · reviewer ${v.reviewer.name}` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The conversation between author and reviewers, with replies, and a box to write in. */
export function Conversation({
  resource: r,
  send,
}: {
  resource: Resource;
  send: (body: string, replyTo: string | null) => Promise<{ data?: Resource }>;
  onSaved?: never;
}) {
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const byId = new Map(r.comments.map((c) => [c.id, c]));

  async function submit() {
    if (!body.trim()) return;
    setBusy(true);
    try {
      await send(body.trim(), replyTo);
      setBody('');
      setReplyTo(null);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-body text-ink font-semibold">Conversation</h3>
      {r.comments.length === 0 ? (
        <p className="text-body-s text-ink-3">No messages yet.</p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Conversation">
          {r.comments.map((c) => (
            <li key={c.id} className={c.replyToId ? 'border-line ml-6 border-l-2 pl-4' : ''}>
              <div className="text-body-s text-ink-3">
                <span className="text-ink font-semibold">{c.author.name}</span> · version{' '}
                {Number(c.version)} · {formatDateTime(c.createdAt)}
                {c.kind !== 'Comment' ? (
                  <>
                    {' '}
                    <Badge
                      tone={
                        c.kind === 'Approved'
                          ? 'success'
                          : c.kind === 'Rejected'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {c.kind === 'Approved'
                        ? 'Approved'
                        : c.kind === 'Rejected'
                          ? 'Not approved'
                          : 'Changes requested'}
                    </Badge>
                  </>
                ) : null}
              </div>
              {c.replyToId && byId.get(c.replyToId) ? (
                <p className="text-body-s text-ink-3 italic">
                  Replying to {byId.get(c.replyToId)!.author.name}
                </p>
              ) : null}
              <p className="text-body text-ink whitespace-pre-line">{c.body}</p>
              {r.status !== 'Archived' ? (
                <Button
                  variant="tertiary"
                  size="sm"
                  onClick={() => setReplyTo(c.id)}
                  aria-label={`Reply to ${c.author.name}`}
                >
                  Reply
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {r.status !== 'Archived' ? (
        <div className="flex flex-col gap-2">
          <Field
            label={
              replyTo
                ? `Reply to ${byId.get(replyTo)?.author.name ?? 'message'}`
                : 'Write a message'
            }
            hint="The author, reviewers and content staff see it."
          >
            <Textarea
              rows={3}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <Button size="sm" loading={busy} disabled={!body.trim()} onClick={() => void submit()}>
              Send
            </Button>
            {replyTo ? (
              <Button size="sm" variant="tertiary" onClick={() => setReplyTo(null)}>
                Not a reply
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
