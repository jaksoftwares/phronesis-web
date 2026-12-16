'use client';

import { RotateCcw } from 'lucide-react';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';

/** Unexpected error while rendering a page. Offers a retry and a reference for support; never shows internals. */
export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="bg-parchment flex min-h-dvh flex-col">
      <header className="border-line bg-paper border-b">
        <div className="mx-auto flex h-20 max-w-[1200px] items-center px-4 sm:px-6">
          <Logo size="sm" href="/" />
        </div>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="flex max-w-lg flex-col items-center gap-5 text-center">
          <p className="eyebrow">Something went wrong</p>
          <h1 className="font-heading text-h1 text-ink font-semibold">
            We couldn&apos;t show this page
          </h1>
          <div className="gold-rule" aria-hidden="true" />
          <p className="text-body-l text-ink-2">
            Please try again. If it keeps happening, contact Phronesis support.
          </p>
          <Button onClick={reset} leadingIcon={<RotateCcw aria-hidden="true" />}>
            Try again
          </Button>
          {error.digest ? (
            <p className="text-caption text-ink-3">
              Reference: <span className="font-mono">{error.digest}</span>
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
}
