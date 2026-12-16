import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { SkipLink } from './public-shell';

/** Centred card for sign-in and other account-access pages: brand header, one task, quiet footer. */
export function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-parchment flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-line bg-paper border-b">
        <div className="mx-auto flex h-20 max-w-[1200px] items-center px-4 sm:px-6">
          <Logo size="sm" href="/" />
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 justify-center px-4 py-10 focus:outline-none sm:py-16"
      >
        <div className="border-line bg-paper flex w-full max-w-md flex-col gap-6 self-start rounded-lg border p-6 sm:p-8">
          <div className="flex flex-col gap-2">
            <h1 className="font-heading text-h1 text-ink font-semibold">{title}</h1>
            {description ? <p className="text-body text-ink-2">{description}</p> : null}
          </div>
          {children}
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
