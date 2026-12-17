import { cva } from 'class-variance-authority';

// Apart from button.tsx, so links and buttons on public pages don't load tailwind-merge (page-speed budget).

export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap select-none',
    'transition-colors duration-[var(--duration-fast)] ease-out',
    'disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress',
    '[&_svg]:size-5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-crimson text-on-crimson hover:bg-crimson-deep active:bg-crimson-deep',
        secondary:
          'border border-crimson bg-paper text-crimson hover:bg-crimson-soft active:bg-crimson-soft',
        tertiary: 'text-crimson hover:bg-crimson-soft active:bg-crimson-soft',
        neutral: 'border border-line-strong bg-paper text-ink hover:bg-parchment-2',
        destructive: 'bg-danger text-on-danger hover:opacity-90 active:opacity-90',
      },
      size: {
        sm: 'h-9 px-3 text-body-s',
        md: 'h-11 px-5 text-body',
        lg: 'h-12 px-6 text-body-l',
        /** A square button holding only an icon. Give it an accessible name. */
        icon: 'size-11',
      },
      fullWidth: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  }
);
