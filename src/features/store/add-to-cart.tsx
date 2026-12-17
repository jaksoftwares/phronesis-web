'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ShoppingCart } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button-variants';
import { Spinner } from '@/components/ui/spinner';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { useRestoredSession } from '@/lib/session/session-provider';
import { CART } from './cart-link';

/**
 * "Add to cart" on a product page. Signed out, it leads to sign-in and back; signed in, it adds the product
 * and offers the cart.
 */
export function AddToCart({
  productId,
  slug,
  title,
}: {
  productId: string;
  slug: string;
  title: string;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { status } = useRestoredSession();
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading') return <div className="h-11" aria-hidden="true" />;
  if (status !== 'authenticated')
    return (
      <div className="flex flex-col gap-2">
        <NextLink
          href={`/login?next=${encodeURIComponent(`/exams/${slug}`)}`}
          className={buttonVariants({ fullWidth: true })}
        >
          Sign in to buy
        </NextLink>
        <p className="text-body-s text-ink-3">
          New here?{' '}
          <NextLink
            href="/register?as=buyer"
            className="text-crimson font-semibold hover:underline"
          >
            Create an account
          </NextLink>
          . It takes a minute.
        </p>
      </div>
    );

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/cart/items', {
        body: { productIds: [productId] },
      });
      if (data) queryClient.setQueryData(api.query.queryOptions('get', CART).queryKey, data);
      setAdded(true);
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {added ? (
        <>
          <p className="text-body-s text-success font-semibold" role="status">
            Added to your cart.
          </p>
          <NextLink href="/account/cart" className={buttonVariants({ fullWidth: true })}>
            Go to your cart
          </NextLink>
        </>
      ) : (
        <button
          type="button"
          className={buttonVariants({ fullWidth: true })}
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={() => void add()}
        >
          {busy ? <Spinner /> : <ShoppingCart aria-hidden="true" />}
          Add to cart<span className="sr-only">: {title}</span>
        </button>
      )}
      {error ? (
        <p role="alert" className="text-body-s text-danger font-semibold">
          {error}
        </p>
      ) : null}
    </div>
  );
}
