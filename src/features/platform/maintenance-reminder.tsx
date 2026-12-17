'use client';

import NextLink from 'next/link';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';
import { useMaintenance } from './use-maintenance';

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
