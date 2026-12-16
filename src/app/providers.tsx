'use client';

import type { ReactNode } from 'react';
import { TooltipProvider } from '@/components/ui/menu';
import { Toaster } from '@/components/ui/toast';
import { MaintenanceNotice } from '@/features/platform/maintenance-notice';
import { ApiProvider } from '@/lib/api/provider';
import { SessionRoot } from '@/lib/session/session-provider';

/** Client-side providers for every page. The session is restored from the cookie on load. */
export function Providers({ apiOrigin, children }: { apiOrigin: string; children: ReactNode }) {
  return (
    <ApiProvider apiOrigin={apiOrigin}>
      <SessionRoot>
        <TooltipProvider>
          {children}
          <MaintenanceNotice />
          <Toaster />
        </TooltipProvider>
      </SessionRoot>
    </ApiProvider>
  );
}
