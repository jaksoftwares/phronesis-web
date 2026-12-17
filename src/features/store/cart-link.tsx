'use client';

import { ShoppingCart } from 'lucide-react';
import NextLink from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { useApi } from '@/lib/api/provider';
import { useRestoredSession } from '@/lib/session/session-provider';

// Apart from the cart page: this is on every public page, which must stay light (page-speed budget).

export const CART = '/api/v1/me/cart';

/** The store header's link: the cart for someone signed in, sign-in otherwise. */
export function StoreHeaderActions() {
  const api = useApi();
  const { status } = useRestoredSession();
  const cart = api.query.useQuery('get', CART, undefined, {
    enabled: status === 'authenticated',
  });
  if (status === 'loading') return null;
  if (status !== 'authenticated')
    return (
      <NextLink
        href="/login?next=%2Fexams"
        className={buttonVariants({ variant: 'neutral', size: 'sm' })}
      >
        Sign in
      </NextLink>
    );
  const count = cart.data?.lines.length ?? 0;
  return (
    <div className="flex items-center gap-2">
      <span className="hidden sm:block">
        <NextLink
          href="/account/purchases"
          className={buttonVariants({ variant: 'neutral', size: 'sm' })}
        >
          My papers
        </NextLink>
      </span>
      <NextLink
        href="/account/cart"
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        aria-label={
          count === 0 ? 'Cart, empty' : `Cart, ${count} ${count === 1 ? 'item' : 'items'}`
        }
      >
        <ShoppingCart className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Cart</span>
        {count > 0 ? <span>({count})</span> : null}
      </NextLink>
    </div>
  );
}
