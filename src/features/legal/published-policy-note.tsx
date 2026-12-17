'use client';

import { useApi } from '@/lib/api/provider';
import type { LegalKind } from './documents';
import { PolicyNote } from './policy-note';

/** The policy note on signed-in pages, which read what is published from the browser. */
export function PublishedPolicyNote({
  kinds,
  before,
}: {
  kinds: readonly LegalKind[];
  before: string;
}) {
  const api = useApi();
  const documents = api.query.useQuery('get', '/api/v1/legal');
  return (
    <PolicyNote
      kinds={kinds}
      published={new Set(documents.data?.map((d) => d.kind))}
      before={before}
    />
  );
}
