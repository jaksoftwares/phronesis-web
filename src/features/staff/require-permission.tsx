'use client';

import type { ReactNode } from 'react';
import { NoPermission } from '@/components/ui/states';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';

/** A Staff Console page for holders of one permission. The API enforces the same rule. */
export function RequirePermission({
  permission,
  children,
}: {
  permission: string;
  children: ReactNode;
}) {
  const { session } = useSession();
  return can(session, permission) ? children : <NoPermission />;
}
