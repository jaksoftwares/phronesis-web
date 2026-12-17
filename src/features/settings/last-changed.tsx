'use client';

import NextLink from 'next/link';
import { formatDateTime } from '@/lib/format';
import { usePermission } from '@/lib/session/session-provider';

/** When staff last changed something, with a way to see who. Nothing if it was never changed. */
export function LastChanged({ at, by }: { at: string | null; by: string | null }) {
  const maySee = usePermission('users.view');
  if (!at) return null;
  return (
    <p className="text-body-s text-ink-3">
      Last changed {formatDateTime(at)}
      {by && maySee ? (
        <>
          {' · '}
          <NextLink
            href={`/staff/users/${by}`}
            className="text-crimson font-semibold hover:underline"
          >
            See who
          </NextLink>
        </>
      ) : null}
    </p>
  );
}
