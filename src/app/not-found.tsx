import type { Metadata } from 'next';
import Image from 'next/image';
import { Logo } from '@/components/brand/logo';
import { TextLink } from '@/components/ui/link';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false },
};

/**
 * Shown for any route that doesn't exist, including unreleased modules. It must look like a
 * finished part of the product, and it must not hint at what is coming.
 */
export default function NotFound() {
  return (
    <div className="bg-parchment flex min-h-dvh flex-col">
      <header className="border-line bg-paper border-b">
        <div className="mx-auto flex h-20 max-w-[1200px] items-center px-4 sm:px-6">
          <Logo size="sm" href="/" />
        </div>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="flex max-w-lg flex-col items-center gap-5 text-center">
          <Image
            src="/brand/web/emblem-256.webp"
            alt=""
            width={112}
            height={112}
            className="rounded-md"
            priority
          />
          <p className="eyebrow">Error 404</p>
          <h1 className="font-heading text-h1 text-ink sm:text-display-l font-semibold">
            This page could not be found
          </h1>
          <div className="gold-rule" aria-hidden="true" />
          <p className="text-body-l text-ink-2">
            The link may be mistyped, or the page may have moved. Check the address, or go back to
            the page you came from.
          </p>
          <TextLink href="/">Go to the home page</TextLink>
        </div>
      </main>
      <footer className="border-line bg-paper border-t">
        <p className="text-caption text-ink-3 mx-auto max-w-[1200px] px-4 py-5 sm:px-6">
          Phronesis Homeschool, Kenya
        </p>
      </footer>
    </div>
  );
}
