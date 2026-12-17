'use client';

import { LifeBuoy } from 'lucide-react';
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';

/** Top-bar "Get help": starts a request that remembers the page the person was on. */
export function GetHelpLink() {
  const pathname = usePathname();
  const inSupport = pathname === '/support' || pathname.startsWith('/support/');
  return (
    <NextLink
      href={inSupport ? '/support' : `/support/new?from=${encodeURIComponent(pathname)}`}
      className="text-ink-2 hover:bg-parchment-2 hover:text-ink text-body-s inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 font-semibold"
    >
      <LifeBuoy className="size-5" strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">Get help</span>
    </NextLink>
  );
}
