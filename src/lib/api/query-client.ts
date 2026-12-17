import { isServer, QueryClient } from '@tanstack/react-query';
import { isApiError } from './errors';

/**
 * Defaults tuned for learners on mobile data: modest caching, no refetch on every tab switch,
 * and automatic retries only for transient failures (network, 5xx, 429), never for 4xx.
 * On the server a client lives for one page render, so it keeps no clean-up timer (TanStack's default
 * there): a timer would hold the whole request in memory for its length (load test, December 2026).
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: isServer ? Infinity : 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) =>
          failureCount < 2 && (!isApiError(error) || error.isTransient),
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      },
      mutations: {
        retry: false,
      },
    },
  });
}
