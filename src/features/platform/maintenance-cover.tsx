'use client';

import { Dialog as DialogPrimitive } from 'radix-ui';
import NextLink from 'next/link';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';

/** What covers the page while the platform is closed. */
export function MaintenanceCover({
  message,
  expectedEnd,
  checking,
  onCheck,
  onSignOut,
}: {
  message: string | null;
  expectedEnd: string | null;
  checking: boolean;
  onCheck: () => void;
  /** Given when someone is signed in. */
  onSignOut?: () => void;
}) {
  return (
    <DialogPrimitive.Root open>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="bg-parchment fixed inset-0 z-[70] flex flex-col overflow-y-auto focus:outline-none"
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <div className="border-line bg-paper border-b">
            <div className="mx-auto flex h-20 max-w-[1200px] items-center px-4 sm:px-6">
              <Logo size="sm" />
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center px-4 py-16">
            <div className="flex max-w-lg flex-col items-center gap-5 text-center">
              <p className="eyebrow">Closed for maintenance</p>
              <DialogPrimitive.Title className="font-heading text-h1 text-ink font-semibold">
                We&apos;ll be back soon
              </DialogPrimitive.Title>
              <div className="gold-rule" aria-hidden="true" />
              <DialogPrimitive.Description className="text-body-l text-ink-2 whitespace-pre-line">
                {message}
              </DialogPrimitive.Description>
              {expectedEnd ? (
                <p className="text-body text-ink-2">
                  We expect to open again by {formatDateTime(expectedEnd)}.
                </p>
              ) : null}
              <p className="text-body-s text-ink-3">
                This page checks every minute and opens by itself.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button loading={checking} onClick={onCheck}>
                  Check now
                </Button>
                {onSignOut ? (
                  <Button variant="neutral" onClick={onSignOut}>
                    Sign out
                  </Button>
                ) : (
                  <Button variant="neutral" asChild>
                    <NextLink href="/login">Staff sign in</NextLink>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
