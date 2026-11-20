import Image from 'next/image';
import NextLink from 'next/link';
import { cn } from '@/lib/utils';

/**
 * Horizontal lockup: emblem + "PHRONESIS" wordmark with "HOMESCHOOL" in small caps (brand §2.1).
 * Interim: the emblem is the raster artwork (public/brand/web, from scripts/brand-assets.mjs) shown at ≥ 48 px
 * so its rays stay legible; the simplified mark replaces it when the vector files arrive (O-12).
 * Always on a white/parchment plate, never on photos or colour.
 * Not a link unless given `href`: the public home page is not built yet, and a logo linking to the
 * 404 page would be a dead end. Signed-in shells link it to the person's own landing page.
 */
export function Logo({
  href = null,
  size = 'md',
  showWordmark = true,
  className,
}: {
  href?: string | null;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}) {
  const px = size === 'sm' ? 48 : size === 'lg' ? 72 : 56;
  const content = (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <Image
        src="/brand/web/emblem-256.webp"
        alt=""
        width={px}
        height={px}
        priority
        className="shrink-0 rounded-sm"
      />
      {showWordmark ? (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              'font-display text-ink font-bold tracking-[0.12em]',
              size === 'lg' ? 'text-h2' : 'text-h3'
            )}
          >
            PHRONESIS
          </span>{' '}
          {/* The space keeps the visible text "PHRONESIS HOMESCHOOL" inside the link's accessible name (WCAG 2.5.3). */}
          <span className="font-display text-crimson mt-1 text-[0.6875rem] font-semibold tracking-[0.32em]">
            HOMESCHOOL
          </span>
        </span>
      ) : null}
    </span>
  );

  if (href === null) {
    return (
      <span role="img" aria-label="Phronesis Homeschool">
        {content}
      </span>
    );
  }
  return (
    <NextLink href={href} aria-label="Phronesis Homeschool home" className="rounded-md">
      {content}
    </NextLink>
  );
}
