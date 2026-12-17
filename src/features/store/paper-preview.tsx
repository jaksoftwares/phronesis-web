'use client';

import { Eye } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button-variants';
import { useReturnedFocus } from '@/lib/use-returned-focus';

const loadDialog = () => import('./paper-preview-dialog');
const PaperPreviewDialog = dynamic(() => loadDialog().then((m) => m.PaperPreviewDialog));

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
  const [open, setOpen] = useState(false);
  const button = useReturnedFocus(open);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        aria-haspopup="dialog"
        onPointerDown={() => void loadDialog()}
        onFocus={() => void loadDialog()}
        onClick={() => setOpen(true)}
      >
        <Eye aria-hidden="true" />
        Preview {pages === 1 ? 'the first page' : `the first ${pages} pages`}
        <span className="sr-only"> of {title}</span>
      </button>
      {open ? (
        <PaperPreviewDialog
          slug={slug}
          paperId={paperId}
          title={title}
          pages={pages}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
