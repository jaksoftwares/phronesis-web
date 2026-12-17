'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { NoPermission } from '@/components/ui/states';
import { Dashboard } from '@/features/reports/dashboard';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { visibleSections } from '@/lib/navigation';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';
import { STAFF_SECTIONS } from '@/lib/staff-sections';

/** The dashboard for those who may see reports; for anyone else, the first page they may use. */
export function StaffHome() {
  const router = useRouter();
  const { session } = useSession();
  const features = useEnabledFeatures();
  const managing = can(session, 'reports.view');
  const first = visibleSections(STAFF_SECTIONS, features, session)[0]?.items[0]?.href;

  useEffect(() => {
    if (first && !managing) router.replace(first);
  }, [first, managing, router]);

  if (managing) return <Dashboard />;

  return first ? (
    <div className="flex justify-center py-10" role="status" aria-live="polite">
      <Spinner />
      <span className="sr-only">Opening the Staff Console</span>
    </div>
  ) : (
    <NoPermission />
  );
}
