'use client';

import { useEffect, useRef, useState } from 'react';
import { Upload } from 'tus-js-client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Alert,
  Card,
  CardBody,
  CardHeader,
  ProgressBar,
  StatusPill,
} from '@/components/ui/display';
import { FileUpload } from '@/components/ui/file-upload';
import { Field } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import {
  VIDEO_STATE,
  isVideoType,
  minutesLabel,
  sizeLabel,
  studioPath,
  workingVersion,
  type FileLink,
  type Resource,
  type StudioMode,
} from './content';

type Saved = (r: Resource | undefined) => void;
type VideoKind = NonNullable<components['schemas']['VideoKind']>;

const MAX_PDF_BYTES = 50 * 1024 * 1024;
const FILE_ROUTE = '/api/v1/files/resources/';

/** The working version's document or video: upload it, check it, and see it as a reviewer would. */
export function ContentCard({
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
  const [viewing, setViewing] = useState<VideoKind | 'document' | null>(null);
  return (
    <Card>
      <CardHeader title={isVideoType(r.type) ? 'Video' : 'Document'} />
      <CardBody className="flex flex-col gap-5">
        {isVideoType(r.type) ? (
          <>
            <VideoSlot
              mode={mode}
              resource={r}
              kind="Main"
              editable={editable}
              onSaved={onSaved}
              onWatch={() => setViewing('Main')}
            />
            <VideoSlot
              mode={mode}
              resource={r}
              kind="Preview"
              editable={editable}
              onSaved={onSaved}
              onWatch={() => setViewing('Preview')}
            />
          </>
        ) : (
          <DocumentSlot
            mode={mode}
            resource={r}
            editable={editable}
            onSaved={onSaved}
            onView={() => setViewing('document')}
          />
        )}
      </CardBody>
      <FilePreview mode={mode} resource={r} what={viewing} onClose={() => setViewing(null)} />
    </Card>
  );
}

function DocumentSlot({
  mode,
  resource: r,
  editable,
  onSaved,
  onView,
}: {
  mode: StudioMode;
  resource: Resource;
  editable: boolean;
  onSaved: Saved;
  onView: () => void;
}) {
  const api = useApi();
  const file = workingVersion(r).file;
  const [chosen, setChosen] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function upload() {
    if (!chosen) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(studioPath(mode, '/api/v1/admin/resources/{id}/file'), {
        params: { path: { id: r.id } },
        body: {} as never,
        bodySerializer: () => {
          const form = new FormData();
          form.append('file', chosen);
          return form;
        },
      });
      onSaved(data);
      setChosen(null);
      toast.success('Document uploaded.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {file ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-body text-ink">
            <strong>{file.name}</strong> · {Number(file.pages)}{' '}
            {Number(file.pages) === 1 ? 'page' : 'pages'} · {sizeLabel(Number(file.sizeBytes))}
          </span>
          <Button variant="secondary" size="sm" onClick={onView}>
            Preview
          </Button>
        </div>
      ) : (
        <p className="text-body-s text-ink-3">
          No document yet. Upload a PDF to send it for review.
        </p>
      )}
      {editable ? (
        <>
          <Field
            label={file ? 'Replace the document' : 'Upload the document'}
            hint="A PDF of up to 50 MB, without a password. Learners only ever get watermarked copies."
          >
            <FileUpload
              accept={['.pdf']}
              maxBytes={MAX_PDF_BYTES}
              value={chosen}
              onValueChange={setChosen}
              onReject={(m) => toast.error(m)}
              disabled={busy}
            />
          </Field>
          <div>
            <Button loading={busy} disabled={!chosen} onClick={() => void upload()}>
              Upload
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** One of a version's videos: the lesson, or the short preview clip of a premium one. Uploads go straight to the video service. */
function VideoSlot({
  mode,
  resource: r,
  kind,
  editable,
  onSaved,
  onWatch,
}: {
  mode: StudioMode;
  resource: Resource;
  kind: VideoKind;
  editable: boolean;
  onSaved: Saved;
  onWatch: () => void;
}) {
  const api = useApi();
  const version = workingVersion(r);
  const video = kind === 'Main' ? version.video : version.previewVideo;
  const [progress, setProgress] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const uploading = useRef<Upload | null>(null);
  useEffect(() => () => void uploading.current?.abort(), []);

  async function refresh(quiet = false) {
    setChecking(true);
    try {
      const { data } = await api.fetch.POST(
        studioPath(mode, '/api/v1/admin/resources/{id}/videos/refresh'),
        { params: { path: { id: r.id } } }
      );
      onSaved(data);
    } catch (e) {
      if (!quiet) toast.error(userMessage(e));
    } finally {
      setChecking(false);
    }
  }

  async function start(file: File) {
    try {
      const { data: ticket } = await api.fetch.POST(
        studioPath(mode, '/api/v1/admin/resources/{id}/video-upload'),
        {
          params: { path: { id: r.id } },
          body: { kind },
        }
      );
      await refresh(true);
      setProgress(0);
      const upload = new Upload(file, {
        endpoint: ticket!.endpoint,
        retryDelays: [0, 3000, 10000, 30000, 60000],
        headers: {
          AuthorizationSignature: ticket!.signature,
          AuthorizationExpire: String(ticket!.expiresAt),
          VideoId: ticket!.videoId,
          LibraryId: ticket!.libraryId,
        },
        metadata: { filetype: file.type, title: file.name },
        onProgress: (sent, total) => setProgress(total ? Math.round((sent / total) * 100) : 0),
        onError: (error) => {
          setProgress(null);
          toast.error(`The upload stopped: ${error.message}. Choose the file again to continue.`);
        },
        onSuccess: () => {
          setProgress(null);
          toast.success(
            'Uploaded. The video is being processed; this page updates when you check.'
          );
          void refresh(true);
        },
      });
      uploading.current = upload;
      upload.start();
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  const label = kind === 'Main' ? 'Lesson video' : 'Preview clip';
  return (
    <section className="flex flex-col gap-3" aria-label={label}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-body text-ink font-semibold">{label}</span>
        {video ? (
          <StatusPill tone={VIDEO_STATE[video.state].tone}>
            {VIDEO_STATE[video.state].label}
          </StatusPill>
        ) : null}
        {video?.seconds != null ? (
          <span className="text-body-s text-ink-3">{minutesLabel(Number(video.seconds))}</span>
        ) : null}
      </div>
      <p className="text-body-s text-ink-3">
        {kind === 'Main'
          ? 'The lesson itself. It can be sent for review once it is ready.'
          : 'Optional: up to 3 minutes that anyone may watch of a premium video. The full video is never shown to people without a plan.'}
      </p>
      {progress != null ? <ProgressBar value={progress} label={`Uploading: ${progress}%`} /> : null}
      <div className="flex flex-wrap gap-2">
        {video?.state === 'Ready' ? (
          <Button variant="secondary" size="sm" onClick={onWatch}>
            Watch
          </Button>
        ) : null}
        {video &&
        (video.state === 'Uploading' || video.state === 'Processing') &&
        progress == null ? (
          <Button variant="tertiary" size="sm" loading={checking} onClick={() => void refresh()}>
            Check now
          </Button>
        ) : null}
        {editable && progress == null ? (
          <>
            <Button
              size="sm"
              variant={video ? 'tertiary' : 'primary'}
              onClick={() => input.current?.click()}
            >
              {video
                ? `Replace the ${kind === 'Main' ? 'video' : 'clip'}`
                : `Upload the ${kind === 'Main' ? 'video' : 'clip'}`}
            </Button>
            <input
              ref={input}
              type="file"
              accept="video/*"
              className="sr-only"
              aria-label={`Choose the ${label.toLowerCase()}`}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void start(file);
              }}
            />
          </>
        ) : null}
      </div>
    </section>
  );
}

/** Opens the document (a watermarked copy, kept in memory) or the video player, through a short-lived link. */
function FilePreview({
  mode,
  resource: r,
  what,
  onClose,
}: {
  mode: StudioMode;
  resource: Resource;
  what: VideoKind | 'document' | null;
  onClose: () => void;
}) {
  const api = useApi();
  const [shown, setShown] = useState<{
    for: string;
    link?: FileLink;
    url?: string;
    error?: string;
  } | null>(null);
  const key = what ? `${r.id}:${what}` : null;
  const current = key && shown?.for === key ? shown : null;

  useEffect(() => {
    if (!what || !key) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    void (async () => {
      const { data: link } = await api.fetch.GET(
        studioPath(mode, '/api/v1/admin/resources/{id}/file-link'),
        {
          params: { path: { id: r.id }, query: { video: what === 'document' ? undefined : what } },
        }
      );
      if (!link || cancelled) return;
      if (link.format === 'Video') {
        setShown({ for: key, link, url: link.url });
        return;
      }

      const { data } = await api.fetch.GET('/api/v1/files/resources/{token}', {
        params: { path: { token: link.url.slice(FILE_ROUTE.length) } },
        parseAs: 'blob',
      });
      if (cancelled) return;
      objectUrl = URL.createObjectURL(data as Blob);
      setShown({ for: key, link, url: objectUrl });
    })().catch((e: unknown) => {
      if (!cancelled) setShown({ for: key, error: userMessage(e) });
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, key, mode, r.id, what]);

  const title =
    what === 'document' ? r.title : `${r.title}: ${what === 'Preview' ? 'preview clip' : 'video'}`;
  return (
    <Dialog open={what !== null} onOpenChange={(o) => !o && onClose()}>
      {what ? (
        <DialogContent
          size="lg"
          title={title}
          description="As reviewers see it. This opening is recorded."
        >
          {current?.error ? (
            <Alert tone="danger" title="It couldn't be opened">
              {current.error}
            </Alert>
          ) : !current?.url ? (
            <div className="flex justify-center py-16" role="status" aria-live="polite">
              <Spinner />
              <span className="sr-only">Opening</span>
            </div>
          ) : current.link?.format === 'Video' ? (
            <div className="relative aspect-video w-full">
              <iframe
                src={current.url}
                title={title}
                className="absolute inset-0 h-full w-full rounded-md"
                allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <iframe
                src={current.url}
                title={title}
                className="border-line h-[70vh] w-full rounded-md border"
              />
              {current.link?.mode === 'Download' ? (
                <a
                  href={current.url}
                  download={`${r.title}.pdf`}
                  className="text-body text-crimson font-semibold hover:underline"
                >
                  Download the worksheet
                </a>
              ) : null}
            </div>
          )}
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
