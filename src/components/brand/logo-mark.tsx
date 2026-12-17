import { clsx } from 'clsx';
import { Emblem } from './emblem';

/** The lockup's artwork alone; {@link Logo} adds its name and link. */
export function LogoMark({
  size = 'md',
  showWordmark = true,
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}) {
  const px = size === 'sm' ? 48 : size === 'lg' ? 72 : 56;
  return (
    <span className={clsx('inline-flex items-center gap-3', className)}>
      <Emblem size={px} file={144} className="shrink-0 rounded-sm" />
      {showWordmark ? (
        <span className="flex flex-col leading-none">
          <span
            className={clsx(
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
}
