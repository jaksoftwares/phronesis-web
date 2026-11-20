'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { createApiClient, type ApiClient } from './client';
import { makeQueryClient } from './query-client';

const ApiContext = createContext<ApiClient | null>(null);

/**
 * Creates the API and query clients once per browser session. `apiOrigin` comes from the server's
 * runtime environment (API_ORIGIN), so the same image serves staging and production.
 */
export function ApiProvider({ apiOrigin, children }: { apiOrigin: string; children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  const [api] = useState(() => createApiClient(apiOrigin));
  return (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  );
}

export function useApi(): ApiClient {
  const api = useContext(ApiContext);
  if (!api) {
    throw new Error('useApi must be used inside <ApiProvider>.');
  }
  return api;
}
