import createFetchClient, { type Middleware } from 'openapi-fetch';
import createQueryHooks from 'openapi-react-query';
import { tokenStore } from '@/lib/session/token-store';
import { announceMaintenance } from './maintenance-signal';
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

const tracing: Middleware = {
  onRequest({ request }) {
    request.headers.set('X-Correlation-Id', correlationId());
    return request;
  },
};

/** Any non-2xx response throws an ApiError, so queries and mutations see one error type. */
const throwOnError: Middleware = {
  async onResponse({ response }) {
    if (!response.ok) {
      const error = await apiErrorFromResponse(response);
      if (error.isMaintenance) announceMaintenance();
      throw error;
    }
    return response;
  },
  onError({ error }) {
    return error instanceof TypeError ? networkError() : (error as Error);
  },
};

/**
 * Sends the in-memory access token. If the API answers 401 (the token expired, e.g. after the laptop
 * slept), renews it once from the session cookie and repeats the request; a second 401 is final.
 */
export function authenticatedFetch(
  refresh: () => Promise<boolean>,
  fetchImpl: (input: Request) => Promise<Response> = (input) => globalThis.fetch(input)
) {
  return async (input: Request): Promise<Response> => {
    const retry = input.clone();
    const send = (request: Request) => {
      const token = tokenStore.get();
      if (token) request.headers.set('Authorization', `Bearer ${token}`);
      return fetchImpl(request);
    };

    const response = await send(input);
    if (
      response.status !== 401 ||
      !tokenStore.get() ||
      new URL(input.url).pathname.includes('/auth/')
    ) {
      return response;
    }
    return (await refresh()) ? send(retry) : response;
  };
}

export function createApiClient(origin: string, refresh: () => Promise<boolean>) {
  const fetchClient = createFetchClient<ApiPaths>({
    baseUrl: origin.replace(/\/+$/, ''),
    // The refresh token is an HttpOnly cookie on the API origin (target architecture §4.4).
    credentials: 'include',
    fetch: authenticatedFetch(refresh),
  });
  fetchClient.use(tracing, throwOnError);
  return { fetch: fetchClient, query: createQueryHooks(fetchClient) };
}

export type ApiClient = ReturnType<typeof createApiClient>;
