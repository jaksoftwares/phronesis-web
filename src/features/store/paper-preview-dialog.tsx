'use client';

import { Dialog, DialogContent } from '@/components/ui/dialog';
import { FileView } from '@/features/content/shared';
import { useApi } from '@/lib/api/provider';

/** A paper's free preview. Loaded when first opened, with the document viewer it needs. */
export function PaperPreviewDialog({
  slug,
  paperId,
  title,
  pages,
  onClose,
}: {
  slug: string;
  paperId: string;
  title: string;
  pages: number;
  onClose: () => void;
}) {
  const api = useApi();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Preview: ${title}`}
        description={`The first ${pages === 1 ? 'page' : `${pages} pages`}, marked as a preview.`}
        size="lg"
      >
        <FileView
          viewKey={`${slug}:${paperId}`}
          title={`Preview of ${title}`}
          load={async () =>
            (
              await api.fetch.GET('/api/v1/store/products/{slug}/papers/{paperId}/preview-link', {
                params: { path: { slug, paperId } },
              })
            ).data
          }
        />
      </DialogContent>
    </Dialog>
  );
}
