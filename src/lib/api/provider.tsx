'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { createSessionManager, type SessionManager } from '@/lib/session/session-manager';
import { createApiClient, type ApiClient } from './client';
import { makeQueryClient } from './query-client';

interface ApiContextValue {
  api: ApiClient;
  sessions: SessionManager;
}

const ApiContext = createContext<ApiContextValue | null>(null);

/**
 * Creates the API client, session manager and query client once per browser session. `apiOrigin` comes
 * from the server's runtime environment (API_ORIGIN), so the same image serves staging and production.
 */
export function ApiProvider({ apiOrigin, children }: { apiOrigin: string; children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  const [value] = useState<ApiContextValue>(() => {
    const sessions = createSessionManager(apiOrigin);
    return { sessions, api: createApiClient(apiOrigin, () => sessions.refresh()) };
  });
  return (
    <ApiContext.Provider value={value}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  );
}

function useApiContext(): ApiContextValue {
  const value = useContext(ApiContext);
  if (!value) {
    throw new Error('useApi must be used inside <ApiProvider>.');
  }
  return value;
}

export function useApi(): ApiClient {
  return useApiContext().api;
}

export function useSessionManager(): SessionManager {
  return useApiContext().sessions;
}
