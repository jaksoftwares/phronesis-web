import { useApi } from '@/lib/api/provider';

const CHECK_EVERY_MS = 60_000;

/** Whether the platform is closed. Checked when a page is opened, when the API refuses a request, and while closed. */
export function useMaintenance(enabled = true) {
  const api = useApi();
  return api.query.useQuery('get', '/api/v1/maintenance', undefined, {
    enabled,
    staleTime: CHECK_EVERY_MS,
    refetchInterval: (query) => (query.state.data?.active ? CHECK_EVERY_MS : false),
  });
}
