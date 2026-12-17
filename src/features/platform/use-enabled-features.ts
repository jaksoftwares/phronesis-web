'use client';

import { useMemo } from 'react';
import { useApi } from '@/lib/api/provider';

/**
 * Released modules from GET /api/v1/features. While loading or on error the set is empty, so
 * navigation shows only platform items rather than links that might lead nowhere.
 */
export function useEnabledFeatures(): ReadonlySet<string> {
  const api = useApi();
  const { data } = api.query.useQuery('get', '/api/v1/features', undefined, { staleTime: 60_000 });
  return useMemo(() => new Set(data ?? []), [data]);
}
