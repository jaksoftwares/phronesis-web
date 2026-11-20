'use client';

import type { ReactNode } from 'react';
import { TooltipProvider } from '@/components/ui/menu';
import { Toaster } from '@/components/ui/toast';
import { ApiProvider } from '@/lib/api/provider';
import { SessionProvider } from '@/lib/session/session-provider';

/**
 * Client-side providers for every page. The session starts anonymous; the identity module (Phase 2)
 * restores it from the refresh cookie and supplies it here.
 */
export function Providers({ apiOrigin, children }: { apiOrigin: string; children: ReactNode }) {
  return (
    <ApiProvider apiOrigin={apiOrigin}>
      <SessionProvider value={{ status: 'anonymous', session: null }}>
        <TooltipProvider>
          {children}
          <Toaster />
        </TooltipProvider>
      </SessionProvider>
    </ApiProvider>
  );
}
