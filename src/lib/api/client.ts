import createFetchClient, { type Middleware } from 'openapi-fetch';
import createQueryHooks from 'openapi-react-query';
import { tokenStore } from '@/lib/session/token-store';
import { apiErrorFromResponse, networkError } from './errors';
import type { paths } from './schema';

/**
 * Typed API client generated from the backend contract (`docs/api/openapi.v1.json`):
 * paths, parameters and bodies are checked at compile time. Pages never call fetch/axios directly;
 * they use the query hooks (`api.useQuery('get', '/api/v1/features')`) from `useApi()`.
 */

export type ApiPaths = paths;

function correlationId(): string {
  return crypto.randomUUID();
}

const authAndTracing: Middleware = {
  onRequest({ request }) {
    const token = tokenStore.get();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    request.headers.set('X-Correlation-Id', correlationId());
    return request;
  },
};

/** Any non-2xx response throws an ApiError, so queries and mutations see one error type. */
const throwOnError: Middleware = {
  async onResponse({ response }) {
    if (!response.ok) {
      throw await apiErrorFromResponse(response);
    }
    return response;
  },
  onError({ error }) {
    return error instanceof TypeError ? networkError() : (error as Error);
  },
};

export function createApiClient(origin: string) {
  const fetchClient = createFetchClient<ApiPaths>({
    baseUrl: origin.replace(/\/+$/, ''),
    // The refresh token is an HttpOnly cookie on the API origin (target architecture §4.4).
    credentials: 'include',
  });
  fetchClient.use(authAndTracing, throwOnError);
  return { fetch: fetchClient, query: createQueryHooks(fetchClient) };
}

export type ApiClient = ReturnType<typeof createApiClient>;
