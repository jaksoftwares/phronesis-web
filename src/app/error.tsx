'use client';

import { LogoMark } from '@/components/brand/logo-mark';
import { buttonVariants } from '@/components/ui/button-variants';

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
          {/* A full page load: after a failure, start from a clean page. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" aria-label="Phronesis Homeschool home" className="rounded-md">
            <LogoMark size="sm" />
          </a>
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
          <button type="button" onClick={reset} className={buttonVariants()}>
            Try again
          </button>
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
