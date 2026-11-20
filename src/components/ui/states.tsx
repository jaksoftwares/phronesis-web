import { BookOpen, Lock, RotateCcw, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { isApiError, userMessage } from '@/lib/api/errors';
import { Button } from './button';

function StateFrame({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-12 text-center',
        className
      )}
    >
      <div className="bg-gold-soft text-gold-text flex size-14 items-center justify-center rounded-full [&_svg]:size-7">
        {icon}
      </div>
      <h2 className="font-heading text-h2 text-ink">{title}</h2>
      {children ? <div className="text-body text-ink-2">{children}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  );
}

/**
 * Nothing here yet — always says why and offers the next step (brand §9),
 * e.g. "No payments yet" + "Make a payment".
 */
export function EmptyState({
  title,
  children,
  action,
  icon = <BookOpen aria-hidden="true" />,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <StateFrame icon={icon} title={title} action={action} className={className}>
      {children}
    </StateFrame>
  );
}

/** A request failed. Shows a person-readable message, a retry, and the reference support can trace. */
export function ErrorState({
  error,
  onRetry,
  title,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  title?: ReactNode;
  className?: string;
}) {
  const offline = isApiError(error) && error.isNetwork;
  const reference = isApiError(error) ? error.traceId : undefined;
  return (
    <StateFrame
      icon={offline ? <WifiOff aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
      title={title ?? (offline ? "You're offline" : "This didn't load")}
      className={className}
      action={
        onRetry ? (
          <Button
            variant="secondary"
            onClick={onRetry}
            leadingIcon={<RotateCcw aria-hidden="true" />}
          >
            Try again
          </Button>
        ) : null
      }
    >
      <p role="alert">{userMessage(error)}</p>
      {reference ? (
        <p className="text-caption text-ink-3 mt-2">
          Reference: <span className="font-mono">{reference}</span>
        </p>
      ) : null}
    </StateFrame>
  );
}

/** Signed in, but not allowed here. */
export function NoPermission({ action, className }: { action?: ReactNode; className?: string }) {
  return (
    <StateFrame
      icon={<Lock aria-hidden="true" />}
      title="You don't have access to this page"
      action={action}
      className={className}
    >
      If you think you should, ask a Phronesis administrator to check your role.
    </StateFrame>
  );
}
