'use client';

import { useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { onMaintenance } from '@/lib/api/maintenance-signal';
import { can } from '@/lib/session/permissions';
import { useSession, useSessionActions } from '@/lib/session/session-provider';
import { useMaintenance } from './use-maintenance';

// On every page, so what it shows is loaded only while the platform is closed.
const MaintenanceCover = dynamic(() =>
  import('./maintenance-cover').then((m) => m.MaintenanceCover)
);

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

  return open ? (
    <MaintenanceCover
      message={data?.message ?? null}
      expectedEnd={data?.expectedEnd ?? null}
      checking={isFetching}
      onCheck={() => void refetch()}
      onSignOut={status === 'authenticated' ? () => void signOut() : undefined}
    />
  ) : null;
}
