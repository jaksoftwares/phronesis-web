'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ShoppingCart, Trash2 } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton, buttonVariants } from '@/components/ui/button';
import { RadioGroup } from '@/components/ui/choice';
import { Alert, Badge, Card, CardBody, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { PublishedPolicyNote } from '@/features/legal/published-policy-note';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatKes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useRestoredSession, useSession } from '@/lib/session/session-provider';
import {
  CountyField,
  serverErrors,
  WithReference,
  type Errors,
} from '@/features/people/details-forms';
import { PRODUCT_KINDS } from './store';

type CartView = components['schemas']['CartView'];
type CartLine = components['schemas']['CartLineView'];
type BuyerDetails = components['schemas']['BuyerDetailsView'];

const SELF = 'self';
const CART = '/api/v1/me/cart';
const DETAILS = '/api/v1/me/buyer-details';

function papersLabel(n: number): string {
  return n === 1 ? '1 paper' : `${n} papers`;
}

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

  if (status === 'loading') return <Skeleton className="h-11 w-full" />;
  if (status !== 'authenticated')
    return (
      <div className="flex flex-col gap-2">
        <NextLink
          href={`/login?next=${encodeURIComponent(`/exams/${slug}`)}`}
          className={buttonVariants({ className: 'w-full' })}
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
          <NextLink href="/account/cart" className={buttonVariants({ className: 'w-full' })}>
            Go to your cart
          </NextLink>
        </>
      ) : (
        <Button
          className="w-full"
          loading={busy}
          leadingIcon={<ShoppingCart aria-hidden="true" />}
          onClick={() => void add()}
        >
          Add to cart<span className="sr-only">: {title}</span>
        </Button>
      )}
      {error ? <Alert tone="danger">{error}</Alert> : null}
    </div>
  );
}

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
      <NextLink
        href="/account/purchases"
        className={cn(buttonVariants({ variant: 'neutral', size: 'sm' }), 'hidden sm:inline-flex')}
      >
        My papers
      </NextLink>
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

/** The cart: what's in it, the buyer's contact details, who the papers are for, and checking out to an invoice. */
export function StoreCart() {
  const api = useApi();
  const cart = api.query.useQuery('get', CART);
  const details = api.query.useQuery('get', DETAILS);

  return (
    <>
      <PageHeader
        title="Your cart"
        description="Check out to get one invoice for everything here, then pay it on M-PESA. Your papers are ready once the payment is confirmed."
      />
      {cart.isPending || details.isPending ? (
        <Skeleton className="h-72 w-full max-w-3xl" />
      ) : cart.isError ? (
        <ErrorState error={cart.error} onRetry={() => void cart.refetch()} />
      ) : details.isError ? (
        <ErrorState error={details.error} onRetry={() => void details.refetch()} />
      ) : cart.data.lines.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          action={
            <Button asChild>
              <NextLink href="/exams">Browse exam papers</NextLink>
            </Button>
          }
        >
          Add papers or bundles from the store, then check out here.
        </EmptyState>
      ) : (
        <div className="grid max-w-5xl gap-6 lg:grid-cols-[1fr_340px]">
          <CartLines cart={cart.data} />
          <Checkout cart={cart.data} details={details.data} />
        </div>
      )}
    </>
  );
}

function CartLines({ cart }: { cart: CartView }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState<string | null>(null);

  async function remove(line: CartLine) {
    setRemoving(line.productId);
    try {
      const { data } = await api.fetch.DELETE('/api/v1/me/cart/items/{productId}', {
        params: { path: { productId: line.productId } },
      });
      if (data) queryClient.setQueryData(api.query.queryOptions('get', CART).queryKey, data);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setRemoving(null);
    }
  }

  const names = new Map(cart.lines.map((l) => [l.productId, l.title]));
  return (
    <section aria-labelledby="cart-items" className="flex flex-col gap-4">
      <h2 id="cart-items" className="sr-only">
        In your cart
      </h2>
      <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
        {cart.lines.map((line) => (
          <li key={line.productId} className="flex items-start justify-between gap-4 px-5 py-4">
            <div className="flex min-w-0 flex-col gap-1">
              <NextLink
                href={`/exams/${line.slug}`}
                className="text-body text-ink font-semibold hover:underline"
              >
                {line.title}
              </NextLink>
              <p className="text-body-s text-ink-2">
                {PRODUCT_KINDS[line.kind]} · {papersLabel(Number(line.papers))}
              </p>
              {!line.available ? (
                <Badge tone="warning">No longer on sale: remove it to check out</Badge>
              ) : null}
            </div>
            <div className="flex shrink-0 items-start gap-2">
              <div className="text-right">
                <p className="text-body text-ink font-semibold tabular-nums">
                  {formatKes(line.priceNow)}
                </p>
                {line.saleOn ? (
                  <p className="text-body-s text-ink-3 tabular-nums">
                    <s>
                      <span className="sr-only">Was </span>
                      {formatKes(line.price)}
                    </s>
                  </p>
                ) : null}
              </div>
              <IconButton
                label={`Remove ${line.title}`}
                icon={<Trash2 aria-hidden="true" />}
                size="sm"
                disabled={removing !== null}
                onClick={() => void remove(line)}
              />
            </div>
          </li>
        ))}
      </ul>
      {cart.overlaps.length > 0 ? (
        <Alert tone="warning" title="Some papers are in your cart twice">
          {cart.overlaps.map((o) => (
            <span key={o.paperId} className="block">
              One paper is in {o.products.map((p) => names.get(p) ?? 'another item').join(' and ')}.
            </span>
          ))}
          Remove one of them so you don&apos;t pay for the same paper twice.
        </Alert>
      ) : null}
    </section>
  );
}

function Checkout({ cart, details }: { cart: CartView; details: BuyerDetails }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { session } = useSession();
  const isGuardian = (session?.roles ?? []).includes('guardian');
  const learners = api.query.useQuery('get', '/api/v1/me/linked-learners', undefined, {
    enabled: isGuardian,
  });
  const linked = (learners.data ?? []).filter(
    (l): l is typeof l & { learnerId: string } => l.status === 'Active' && l.learnerId != null
  );
  const [editing, setEditing] = useState(!details.saved);
  const [forWhom, setForWhom] = useState(SELF);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkOut() {
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/cart/checkout', {
        body: { forLearnerId: forWhom === SELF ? null : forWhom },
      });
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', CART).queryKey,
      });
      if (data) router.push(`/account/orders/${data.id}`);
    } catch (e) {
      setError(userMessage(e));
      setBusy(false);
    }
  }

  return (
    <aside className="flex flex-col gap-4">
      <Card>
        <CardBody className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-h3 text-ink font-bold">Total</h2>
            <p className="text-h2 text-ink font-bold tabular-nums">{formatKes(cart.total)}</p>
          </div>
          {editing ? (
            <BuyerDetailsForm details={details} onSaved={() => setEditing(false)} />
          ) : (
            <div className="flex flex-col gap-1">
              <p className="text-body-s text-ink-2 font-semibold">Your details</p>
              <p className="text-body-s text-ink">
                {details.name} · {details.email}
                {details.phoneNumber ? ` · ${details.phoneNumber}` : ''}
              </p>
              <p className="text-body-s text-ink-3">Printed on every copy of your papers.</p>
              <Button
                variant="tertiary"
                size="sm"
                className="self-start"
                onClick={() => setEditing(true)}
              >
                Change your details
              </Button>
            </div>
          )}
          {linked.length > 0 ? (
            <div className="flex flex-col gap-1">
              <p id="cart-for" className="text-body-s text-ink-2 font-semibold">
                Who are the papers for?
              </p>
              <RadioGroup
                aria-labelledby="cart-for"
                options={[
                  { value: SELF, label: 'Yourself' },
                  ...linked.map((l) => ({
                    value: l.learnerId,
                    label: `${l.name ?? 'Linked learner'} (you get them too)`,
                  })),
                ]}
                value={forWhom}
                onValueChange={setForWhom}
              />
            </div>
          ) : null}
          <PublishedPolicyNote kinds={['ExamLicence', 'Refunds']} before="Before you pay" />
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Button
            loading={busy}
            disabled={editing || !cart.canCheckOut}
            onClick={() => void checkOut()}
          >
            Check out and get the invoice
          </Button>
          {!cart.canCheckOut && !editing ? (
            <p className="text-body-s text-ink-3">
              Remove items no longer on sale, or papers that are in your cart twice, to check out.
            </p>
          ) : null}
        </CardBody>
      </Card>
    </aside>
  );
}

function BuyerDetailsForm({ details, onSaved }: { details: BuyerDetails; onSaved: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState(details.phoneNumber ?? '');
  const [county, setCounty] = useState<string | null>(
    details.countyCode == null ? null : String(details.countyCode)
  );
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setMessage(null);
    if (!county) {
      setErrors({ countyCode: 'Choose your county.' });
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT('/api/v1/me/buyer-details', {
        body: { phoneNumber: phone, countyCode: Number(county) },
      });
      if (data) queryClient.setQueryData(api.query.queryOptions('get', DETAILS).queryKey, data);
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', CART).queryKey,
      });
      onSaved();
    } catch (error) {
      const { fields, message: text } = serverErrors(error);
      setErrors(fields);
      setMessage(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3" noValidate>
      <p className="text-body-s text-ink-2">
        Your name, email and phone number are printed on every copy of your papers, so a shared copy
        leads back to you.
      </p>
      <Field label="Phone number" required hint="e.g. 0712 345 678" error={errors.phoneNumber}>
        <Input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </Field>
      <WithReference>
        {(data) => (
          <CountyField data={data} value={county} onChange={setCounty} error={errors.countyCode} />
        )}
      </WithReference>
      {message ? <Alert tone="danger">{message}</Alert> : null}
      <Button type="submit" variant="secondary" loading={busy}>
        Save your details
      </Button>
    </form>
  );
}
