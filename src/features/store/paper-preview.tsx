'use client';

import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { FileView } from '@/features/content/shared';
import { useApi } from '@/lib/api/provider';

/**
 * Opens a paper's free preview: its first pages only, watermarked as a preview. The link is asked for
 * when the dialog opens, so nothing is fetched for papers nobody previews.
 */
export function PaperPreview({
  slug,
  paperId,
  title,
  pages,
}: {
  slug: string;
  paperId: string;
  title: string;
  pages: number;
}) {
  const api = useApi();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" leadingIcon={<Eye aria-hidden="true" />}>
          Preview {pages === 1 ? 'the first page' : `the first ${pages} pages`}
          <span className="sr-only"> of {title}</span>
        </Button>
      </DialogTrigger>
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
