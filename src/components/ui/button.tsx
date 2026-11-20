import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';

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
      },
      fullWidth: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  }
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  /** Render the child element (e.g. a Link) with button styling. */
  asChild?: boolean;
  /** Shows a spinner, disables the button and announces "busy" to assistive technology. */
  loading?: boolean;
  leadingIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    fullWidth,
    asChild,
    loading = false,
    leadingIcon,
    disabled,
    children,
    type,
    ...props
  },
  ref
) {
  const classes = cn(buttonVariants({ variant, size, fullWidth }), className);
  if (asChild) {
    return (
      <Slot.Root ref={ref} className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner /> : leadingIcon}
      {children}
    </button>
  );
});

export interface IconButtonProps extends Omit<
  ButtonProps,
  'children' | 'leadingIcon' | 'fullWidth'
> {
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  icon: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, className, size = 'md', variant = 'tertiary', ...props },
  ref
) {
  return (
    <Button
      ref={ref}
      variant={variant}
      size={size}
      aria-label={label}
      title={label}
      className={cn(
        size === 'sm' ? 'w-9 px-0' : size === 'lg' ? 'w-12 px-0' : 'w-11 px-0',
        className
      )}
      {...props}
    >
      {props.loading ? null : icon}
    </Button>
  );
});
