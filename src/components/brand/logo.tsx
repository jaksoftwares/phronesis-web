import NextLink from 'next/link';
import { LogoMark } from './logo-mark';

/**
 * Horizontal lockup: emblem + "PHRONESIS" wordmark with "HOMESCHOOL" in small caps (brand §2.1).
 * Interim: the emblem is the raster artwork (public/brand/web, from scripts/brand-assets.mjs) shown at ≥ 48 px
 * so its rays stay legible; the simplified mark replaces it when the vector files arrive (O-12).
 * Always on a white/parchment plate, never on photos or colour.
 * Not a link unless given `href`: public pages link it to the home page, signed-in shells to the
 * person's own landing page.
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
  const content = <LogoMark size={size} showWordmark={showWordmark} className={className} />;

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
