'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/display';
import { Spinner } from '@/components/ui/spinner';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { TeacherDocument } from '@/features/teaching/application';
import { DOCUMENT_TYPES } from '@/features/teaching/application';

/**
 * Shows an applicant's document inside the console. The file is fetched with the reviewer's token
 * (each opening is logged by the API) and kept only in memory for as long as the viewer is open.
 */
export function DocumentViewer({
  applicationId,
  document,
  onClose,
}: {
  applicationId: string;
  document: TeacherDocument | null;
  onClose: () => void;
}) {
  const api = useApi();
  // The result belongs to one document; a result for another one means this one is still loading.
  const [loaded, setLoaded] = useState<{ id: string; url?: string; error?: string } | null>(null);
  const current = document && loaded?.id === document.id ? loaded : null;
  const url = current?.url ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    if (!document) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    api.fetch
      .GET('/api/v1/admin/teacher-applications/{applicationId}/documents/{documentId}/file', {
        params: { path: { applicationId, documentId: document.id } },
        parseAs: 'blob',
      })
      .then(({ data }) => {
        if (cancelled || !data) return;
        objectUrl = URL.createObjectURL(data as Blob);
        setLoaded({ id: document.id, url: objectUrl });
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoaded({ id: document.id, error: userMessage(e) });
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, applicationId, document]);

  const isPdf = document?.contentType === 'application/pdf';
  return (
    <Dialog
      open={document !== null}
      onOpenChange={(open) => {
        if (open) return;
        setLoaded(null); // its object URL is revoked as the viewer closes
        onClose();
      }}
    >
      {document ? (
        <DialogContent
          size="lg"
          title={DOCUMENT_TYPES[document.type].label}
          description={`${document.fileName}. This viewing is recorded.`}
        >
          {error ? (
            <Alert tone="danger" title="The document couldn't be opened">
              {error}
            </Alert>
          ) : !url ? (
            <div className="flex justify-center py-16" role="status" aria-live="polite">
              <Spinner />
              <span className="sr-only">Opening the document</span>
            </div>
          ) : isPdf ? (
            <iframe
              src={url}
              title={`${DOCUMENT_TYPES[document.type].label}: ${document.fileName}`}
              className="border-line h-[70vh] w-full rounded-md border"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- a private, in-memory file; next/image can't optimise it
            <img
              src={url}
              alt={`${DOCUMENT_TYPES[document.type].label} uploaded by the applicant`}
              className="mx-auto max-h-[70vh] w-auto"
            />
          )}
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
