import type { ReactNode } from 'react';
import { SiteShell } from '@/features/website/site-shell';

/** The public frame around the exam papers store: the site's own, with the cart in the header. */
export function StoreShell({ children }: { children: ReactNode }) {
  return (
    <SiteShell store>
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 sm:py-12">{children}</div>
    </SiteShell>
  );
}
