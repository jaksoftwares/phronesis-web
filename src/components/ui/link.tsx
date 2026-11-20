import NextLink from 'next/link';
import { ExternalLink } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

type TextLinkProps = ComponentProps<typeof NextLink> & {
  /** Opens in a new tab with rel="noopener noreferrer" and an icon + hidden hint. */
  external?: boolean;
  tone?: 'brand' | 'inherit';
};

/** In-text and standalone links. Always underlined on hover; brand colour by default. */
export function TextLink({
  className,
  external,
  tone = 'brand',
  children,
  ...props
}: TextLinkProps) {
  return (
    <NextLink
      className={cn(
        'inline-flex items-center gap-1 rounded-sm font-semibold underline-offset-4 hover:underline',
        tone === 'brand' ? 'text-crimson hover:text-crimson-deep' : 'text-current',
        className
      )}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...props}
    >
      {children}
      {external ? (
        <>
          <ExternalLink className="size-4" aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </>
      ) : null}
    </NextLink>
  );
}
