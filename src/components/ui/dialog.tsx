'use client';

import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const overlay = 'fixed inset-0 z-50 animate-fade-in bg-ink/40 backdrop-blur-[1px]';

/** Centred modal. Focus is trapped and returned on close; Escape closes. */
export function DialogContent({
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlay} />
      <DialogPrimitive.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col',
          'animate-pop-in border-line bg-paper shadow-overlay rounded-lg border',
          size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-3xl' : 'max-w-xl',
          className
        )}
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <div className="border-line flex items-start justify-between gap-4 border-b px-6 py-4">
          <div className="flex flex-col gap-1">
            <DialogPrimitive.Title className="font-heading text-h2 text-ink">
              {title}
            </DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="text-body-s text-ink-2">
                {description}
              </DialogPrimitive.Description>
            ) : null}
          </div>
          <DialogPrimitive.Close
            className="text-ink-2 hover:bg-parchment-2 -mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md"
            aria-label="Close"
          >
            <X className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
        </div>
        {children ? <div className="overflow-y-auto px-6 py-5">{children}</div> : null}
        {footer ? (
          <div className="border-line flex flex-wrap justify-end gap-3 border-t px-6 py-4">
            {footer}
          </div>
        ) : null}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/** Side sheet for filters, details and mobile navigation. */
export function DrawerContent({
  title,
  description,
  children,
  side = 'right',
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  side?: 'left' | 'right';
  className?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlay} />
      <DialogPrimitive.Content
        className={cn(
          'bg-paper shadow-overlay fixed inset-y-0 z-50 flex w-[min(24rem,calc(100vw-3rem))] flex-col',
          side === 'right'
            ? 'animate-slide-in-right border-line right-0 border-l'
            : 'animate-slide-in-left border-line left-0 border-r',
          className
        )}
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <div className="border-line flex items-center justify-between gap-4 border-b px-5 py-4">
          <DialogPrimitive.Title className="font-heading text-h2 text-ink">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Close
            className="text-ink-2 hover:bg-parchment-2 -mr-2 inline-flex size-10 items-center justify-center rounded-md"
            aria-label="Close"
          >
            <X className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
        </div>
        {description ? (
          <DialogPrimitive.Description className="text-body-s text-ink-2 px-5 pt-4">
            {description}
          </DialogPrimitive.Description>
        ) : null}
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'destructive';
  /**
   * May return a promise; the dialog shows a busy state and stays open if it rejects.
   * Report failures inside onConfirm (e.g. toast.error); the dialog swallows the rejection.
   */
  onConfirm: () => void | Promise<void>;
}

/** Replaces window.confirm (never used in this product). Name the action in the confirm button. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'default',
  onConfirm,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // Stay open so the person can retry or cancel; onConfirm reports the error (toast or alert).
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent
        size="sm"
        title={title}
        description={description}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                {cancelLabel}
              </Button>
            </DialogClose>
            <Button
              variant={tone === 'destructive' ? 'destructive' : 'primary'}
              loading={busy}
              onClick={confirm}
            >
              {confirmLabel}
            </Button>
          </>
        }
      />
    </Dialog>
  );
}
