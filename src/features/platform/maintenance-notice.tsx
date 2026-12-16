'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Dialog as DialogPrimitive } from 'radix-ui';
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { onMaintenance } from '@/lib/api/maintenance-signal';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/session/permissions';
import { useSession, useSessionActions } from '@/lib/session/session-provider';

const CHECK_EVERY_MS = 60_000;

/** Whether the platform is closed. Checked when a page is opened, when the API refuses a request, and while closed. */
function useMaintenance(enabled = true) {
  const api = useApi();
  return api.query.useQuery('get', '/api/v1/maintenance', undefined, {
    enabled,
    staleTime: CHECK_EVERY_MS,
    refetchInterval: (query) => (query.state.data?.active ? CHECK_EVERY_MS : false),
  });
}

/**
 * Covers the page while the platform is closed, with what staff wrote. The page stays underneath, so whatever the
 * person was typing is still there when it opens again. Signing in stays possible, for the people doing the work.
 */
export function MaintenanceNotice() {
  const { data, refetch, isFetching } = useMaintenance();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const { status, session } = useSession();
  const { signOut } = useSessionActions();
  const wasClosed = useRef(false);

  const active = data?.active ?? false;
  const open = active && pathname !== '/login' && !can(session, 'admin.maintenance');

  useEffect(() => onMaintenance(() => void refetch()), [refetch]);

  // Open again: load what was refused in the meantime, and leave everything else as it is.
  useEffect(() => {
    if (wasClosed.current && !active)
      void queryClient.refetchQueries({
        type: 'active',
        predicate: (q) => q.state.status === 'error',
      });
    wasClosed.current = active;
  }, [active, queryClient]);

  return (
    <DialogPrimitive.Root open={open}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="bg-parchment fixed inset-0 z-[70] flex flex-col overflow-y-auto focus:outline-none"
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <div className="border-line bg-paper border-b">
            <div className="mx-auto flex h-20 max-w-[1200px] items-center px-4 sm:px-6">
              <Logo size="sm" />
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center px-4 py-16">
            <div className="flex max-w-lg flex-col items-center gap-5 text-center">
              <p className="eyebrow">Closed for maintenance</p>
              <DialogPrimitive.Title className="font-heading text-h1 text-ink font-semibold">
                We&apos;ll be back soon
              </DialogPrimitive.Title>
              <div className="gold-rule" aria-hidden="true" />
              <DialogPrimitive.Description className="text-body-l text-ink-2 whitespace-pre-line">
                {data?.message}
              </DialogPrimitive.Description>
              {data?.expectedEnd ? (
                <p className="text-body text-ink-2">
                  We expect to open again by {formatDateTime(data.expectedEnd)}.
                </p>
              ) : null}
              <p className="text-body-s text-ink-3">
                This page checks every minute and opens by itself.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button loading={isFetching} onClick={() => void refetch()}>
                  Check now
                </Button>
                {status === 'authenticated' ? (
                  <Button variant="neutral" onClick={() => void signOut()}>
                    Sign out
                  </Button>
                ) : (
                  <Button variant="neutral" asChild>
                    <NextLink href="/login">Staff sign in</NextLink>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** In the Staff Console, for those who still get in while everyone else is shut out: so nobody forgets to open it. */
export function MaintenanceReminder() {
  const { session } = useSession();
  const mayRun = can(session, 'admin.maintenance');
  const { data } = useMaintenance(mayRun);
  if (!mayRun || !data?.active) return null;
  return (
    <Alert
      tone="warning"
      title="Phronesis is closed for maintenance"
      className="mb-6"
      action={
        <Button variant="neutral" size="sm" asChild>
          <NextLink href="/staff/maintenance">Open it again</NextLink>
        </Button>
      }
    >
      Only people who run the maintenance can use it. It stays closed until someone opens it.
    </Alert>
  );
}
