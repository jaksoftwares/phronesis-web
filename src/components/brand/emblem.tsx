const SOURCES = {
  144: '/brand/web/emblem-144.webp',
  256: '/brand/web/emblem-256.webp',
  512: '/brand/web/emblem-512.webp',
} as const;

/**
 * The emblem artwork, already sized for the web (scripts/brand-assets.mjs). A plain image rather than
 * next/image: there is nothing left to optimise, and public pages are spared that component's script.
 */
export function Emblem({
  size,
  file,
  alt = '',
  className,
}: {
  /** Width and height on the page, in pixels. */
  size: number;
  /** The artwork to use: at least twice `size`, for sharp phone screens. */
  file: keyof typeof SOURCES;
  alt?: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-sized artwork, see above
    <img
      src={SOURCES[file]}
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      className={className}
    />
  );
}
