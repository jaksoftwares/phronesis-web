import { cva, type VariantProps } from 'class-variance-authority';
import { AlertTriangle, CheckCircle2, Circle, Clock, Info, XCircle } from 'lucide-react';
import { Avatar as AvatarPrimitive } from 'radix-ui';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/* ---------- Card ---------- */

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('border-line bg-paper rounded-md border', className)} {...props} />;
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'border-line flex items-start justify-between gap-4 border-b px-5 py-4',
        className
      )}
    >
      <div className="flex flex-col gap-1">
        <h3 className="text-h3 text-ink font-bold">{title}</h3>
        {description ? <p className="text-body-s text-ink-2">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 py-4', className)} {...props} />;
}

/* ---------- Badge and status pill ---------- */

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'bg-parchment-2 text-ink-2',
        brand: 'bg-crimson-soft text-crimson-deep',
        gold: 'bg-gold-soft text-gold-text',
        success: 'bg-success-soft text-success',
        warning: 'bg-warning-soft text-warning',
        danger: 'bg-danger-soft text-danger',
        info: 'bg-info-soft text-info',
      },
    },
    defaultVariants: { tone: 'neutral' },
  }
);

export type Tone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

export function Badge({
  tone,
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

const toneIcons: Record<Tone, typeof Circle> = {
  neutral: Circle,
  brand: Circle,
  gold: Circle,
  success: CheckCircle2,
  warning: Clock,
  danger: XCircle,
  info: Info,
};

/**
 * One business state = one tone + icon + plain words ("Awaiting confirmation"), so state never
 * relies on colour alone (brand §3.3). Map domain states to pills in each feature, not here.
 */
export function StatusPill({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: ReactNode;
  className?: string;
}) {
  const Icon = toneIcons[tone];
  return (
    <Badge tone={tone} className={cn('py-1 pr-3 pl-2', className)}>
      <Icon className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
      {children}
    </Badge>
  );
}

/* ---------- Avatar ---------- */

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase() ||
    '?'
  );
}

export function Avatar({
  name,
  src,
  size = 'md',
}: {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <AvatarPrimitive.Root
      className={cn(
        'bg-crimson-soft text-crimson-deep inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none',
        size === 'sm'
          ? 'text-caption size-8'
          : size === 'lg'
            ? 'text-h3 size-14'
            : 'text-body-s size-10'
      )}
    >
      {src ? <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" /> : null}
      <AvatarPrimitive.Fallback aria-label={name}>{initials(name)}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}

/* ---------- Alerts ---------- */

const alertIcons = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
} as const;
const alertTones = {
  info: 'border-info/30 bg-info-soft text-ink [&_.alert-icon]:text-info',
  success: 'border-success/30 bg-success-soft text-ink [&_.alert-icon]:text-success',
  warning: 'border-warning/30 bg-warning-soft text-ink [&_.alert-icon]:text-warning',
  danger: 'border-danger/30 bg-danger-soft text-ink [&_.alert-icon]:text-danger',
} as const;

/**
 * Inline message inside a page or form. Danger and warning alerts are announced (role="alert");
 * info and success use role="status".
 */
export function Alert({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: keyof typeof alertTones;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const Icon = alertIcons[tone];
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-md border px-4 py-3', alertTones[tone], className)}
    >
      <Icon className="alert-icon mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-body-s text-ink-2">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}

/* ---------- Skeleton and progress ---------- */

/** Loading placeholder shaped like the content it stands in for. Hidden from assistive technology. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'bg-parchment-2 animate-pulse rounded-sm motion-reduce:animate-none',
        className
      )}
    />
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = true,
  tone = 'brand',
}: {
  value: number;
  max?: number;
  label: string;
  showValue?: boolean;
  tone?: 'brand' | 'gold' | 'success';
}) {
  const percent = Math.round((Math.min(Math.max(value, 0), max) / max) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-body-s flex items-baseline justify-between gap-2">
        <span className="text-ink font-semibold">{label}</span>
        {showValue ? <span className="text-ink-2 tabular-nums">{percent}%</span> : null}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="bg-parchment-2 h-2 overflow-hidden rounded-full"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-[var(--duration-slow)]',
            tone === 'gold' ? 'bg-gold' : tone === 'success' ? 'bg-success' : 'bg-crimson'
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
