import type { ReactNode } from 'react';
import { PublicShell } from '@/components/layout/public-shell';
import { StoreHeaderActions } from '@/features/store/cart-link';
import { SiteAccountLinks } from './site-account-links';
import { siteFacts, siteLinks } from './site-facts';

/**
 * The frame around every public page: one header, menu and footer. The exam papers store shows the cart
 * in the header; other pages show sign-in, or the way back to a signed-in person's own area.
 */
export async function SiteShell({
  store = false,
  children,
}: {
  store?: boolean;
  children: ReactNode;
}) {
  const facts = await siteFacts();
  const { nav, menu, footer } = siteLinks(facts);
  const signUpOpen = facts.released.has('registration');
  return (
    <PublicShell
      nav={nav}
      menu={menu}
      footerLinks={footer}
      headerActions={
        store ? (
          <StoreHeaderActions />
        ) : (
          <div className="hidden sm:block">
            <SiteAccountLinks signUpOpen={signUpOpen} />
          </div>
        )
      }
      menuActions={<SiteAccountLinks signUpOpen={signUpOpen} stacked />}
    >
      {children}
    </PublicShell>
  );
}
