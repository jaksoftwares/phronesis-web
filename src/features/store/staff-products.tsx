'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  Alert,
  Badge,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatKes } from '@/lib/format';
import { PRODUCT_KINDS } from './store';

type Summary = components['schemas']['StoreProductSummary'];
type Product = components['schemas']['StoreProductView'];
type ProductStatus = components['schemas']['StoreProductStatus'];
type ProductKind = components['schemas']['StoreProductKind'];
type Sellable = components['schemas']['SellablePaper'];

const ANY = 'any';
const LIST = '/api/v1/admin/store/products';
const DETAIL = '/api/v1/admin/store/products/{id}';

export const PRODUCT_STATUS: Record<ProductStatus, { label: string; tone: Tone }> = {
  Draft: { label: 'Draft', tone: 'neutral' },
  Listed: { label: 'In the store', tone: 'success' },
  Unlisted: { label: 'Unlisted', tone: 'warning' },
  Retired: { label: 'Retired', tone: 'danger' },
};

/** A datetime-local value in Kenya time from an ISO time, and back. */
function toLocal(iso: string | null): string {
  return iso ? new Date(Date.parse(iso) + 3 * 3_600_000).toISOString().slice(0, 16) : '';
}

function fromLocal(local: string): string | null {
  return local ? `${local}:00+03:00` : null;
}

/** Staff Console → Store → Products: papers and bundles for sale, drafts and retired ones included. */
export function StoreProductsList() {
  const api = useApi();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ANY);
  const products = api.query.useQuery('get', LIST, {
    params: {
      query: {
        search: search || undefined,
        status: status === ANY ? undefined : (status as ProductStatus),
      },
    },
  });

  const columns: readonly Column<Summary>[] = [
    {
      key: 'title',
      header: 'Product',
      cell: (p) => (
        <div className="flex flex-col">
          <NextLink
            href={`/staff/store/${p.id}`}
            className="text-crimson font-semibold hover:underline"
          >
            {p.title}
          </NextLink>
          <span className="text-body-s text-ink-3 font-mono">{p.slug}</span>
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Kind',
      cell: (p) => (
        <span>
          {PRODUCT_KINDS[p.kind]}
          <span className="text-body-s text-ink-3 block">
            {Number(p.papers) === 1 ? '1 paper' : `${Number(p.papers)} papers`}
          </span>
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      cell: (p) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatKes(p.priceNow)}
          {p.saleOn ? (
            <span className="text-body-s text-ink-3 block">Sale, from {formatKes(p.price)}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (p) => (
        <div className="flex flex-wrap gap-1.5">
          <StatusPill tone={PRODUCT_STATUS[p.status].tone}>
            {PRODUCT_STATUS[p.status].label}
          </StatusPill>
          {p.isFeatured ? <Badge tone="brand">Featured</Badge> : null}
          {p.isNew ? <Badge tone="info">New</Badge> : null}
        </div>
      ),
    },
    { key: 'listed', header: 'Listed', cell: (p) => (p.listedAt ? formatDate(p.listedAt) : '—') },
  ];

  const filtered = Boolean(search) || status !== ANY;
  return (
    <>
      <PageHeader
        title="Store products"
        description="Single papers and bundles sold in the exam papers store. A product stays a draft until you put it in the store."
        actions={
          <Button asChild>
            <NextLink href="/staff/store/new">
              <Plus aria-hidden="true" className="size-4" /> New product
            </NextLink>
          </Button>
        }
      />
      <form
        role="search"
        className="mb-5 grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(draft.trim());
        }}
      >
        <Field label="Title or address">
          <Input
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field label="Status">
          <Select
            options={[
              { value: ANY, label: 'Any status' },
              ...(Object.keys(PRODUCT_STATUS) as ProductStatus[]).map((s) => ({
                value: s,
                label: PRODUCT_STATUS[s].label,
              })),
            ]}
            value={status}
            onValueChange={setStatus}
          />
        </Field>
        <Button type="submit" variant="secondary" leadingIcon={<Search aria-hidden="true" />}>
          Search
        </Button>
      </form>
      <DataTable
        caption="Store products"
        captionHidden
        columns={columns}
        rows={products.data}
        rowKey={(p) => p.id}
        loading={products.isPending}
        error={products.isError ? products.error : undefined}
        onRetry={() => void products.refetch()}
        empty={
          <EmptyState title={filtered ? 'No product matches' : 'No products yet'}>
            {filtered
              ? 'Try another title or status.'
              : 'Create the first product from published past papers and exams.'}
          </EmptyState>
        }
      />
    </>
  );
}

interface PaperChoice {
  id: string;
  reference: string;
  title: string;
  sellable: boolean;
  problems: readonly string[];
}

interface Draft {
  title: string;
  slug: string;
  description: string;
  kind: ProductKind;
  papers: PaperChoice[];
  price: string;
  salePrice: string;
  saleStartsAt: string;
  saleEndsAt: string;
  previewPages: string;
  downloadLimit: string;
  linkMinutes: string;
  schemes: 'request' | 'included';
  schemePrice: string;
}

function draftOf(p?: Product): Draft {
  return {
    title: p?.title ?? '',
    slug: p?.slug ?? '',
    description: p?.description ?? '',
    kind: p?.kind ?? 'Paper',
    papers: (p?.papers ?? []).map((x) => ({ ...x })),
    price: p ? String(Number(p.price)) : '',
    salePrice: p?.salePrice != null ? String(Number(p.salePrice)) : '',
    saleStartsAt: toLocal(p?.saleStartsAt ?? null),
    saleEndsAt: toLocal(p?.saleEndsAt ?? null),
    previewPages: String(Number(p?.previewPages ?? 2)),
    downloadLimit: String(Number(p?.downloadLimit ?? 5)),
    linkMinutes: String(Number(p?.linkMinutes ?? 15)),
    schemes: p?.markingSchemesIncluded ? 'included' : 'request',
    schemePrice: p?.markingSchemePrice != null ? String(Number(p.markingSchemePrice)) : '',
  };
}

function termsOf(d: Draft) {
  const number = (s: string) => (s.trim() === '' ? null : Number(s));
  return {
    title: d.title.trim(),
    description: d.description.trim() || null,
    kind: d.kind,
    paperIds: d.papers.map((p) => p.id),
    price: Number(d.price) || 0,
    salePrice: number(d.salePrice),
    saleStartsAt: fromLocal(d.saleStartsAt),
    saleEndsAt: fromLocal(d.saleEndsAt),
    previewPages: number(d.previewPages),
    downloadLimit: number(d.downloadLimit),
    linkMinutes: number(d.linkMinutes),
    markingSchemesIncluded: d.schemes === 'included',
    markingSchemePrice: d.schemes === 'included' ? null : number(d.schemePrice),
  };
}

/** Staff Console → Store → one product, or a new one. */
export function StoreProductEditor({ id }: { id?: string }) {
  const api = useApi();
  const product = api.query.useQuery(
    'get',
    DETAIL,
    { params: { path: { id: id ?? '' } } },
    { enabled: id != null }
  );
  const crumbs = (
    <Breadcrumbs
      className="mb-3"
      items={[
        { label: 'Store products', href: '/staff/store' },
        { label: id ? 'Product' : 'New product' },
      ]}
    />
  );
  if (id && product.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (id && product.isError)
    return (
      <>
        {crumbs}
        <ErrorState error={product.error} onRetry={() => void product.refetch()} />
      </>
    );
  const p = id ? product.data : undefined;
  return (
    <>
      {crumbs}
      <Editor key={p ? `${p.id}-${p.status}-${p.isFeatured}-${p.price}` : 'new'} product={p} />
    </>
  );
}

type Action = 'list' | 'unlist' | 'retire' | 'feature' | 'unfeature';

const ACTION_DONE: Record<Action, string> = {
  list: 'The product is in the store.',
  unlist: 'Unlisted. People with the link can still buy it.',
  retire: 'Retired. It can no longer be bought.',
  feature: 'Featured at the top of the store.',
  unfeature: 'No longer featured.',
};

function Editor({ product: p }: { product?: Product }) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [d, setD] = useState<Draft>(() => draftOf(p));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [confirmRetire, setConfirmRetire] = useState(false);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const error = (key: string) => errors[key]?.join(' ');
  const editable = p?.status !== 'Retired';

  async function refresh(updated: Product) {
    queryClient.setQueryData(
      api.query.queryOptions('get', DETAIL, { params: { path: { id: updated.id } } }).queryKey,
      updated
    );
    await queryClient.invalidateQueries({
      queryKey: api.query.queryOptions('get', LIST).queryKey.slice(0, 2),
    });
  }

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      if (p) {
        const { data } = await api.fetch.PUT(DETAIL, {
          params: { path: { id: p.id } },
          body: termsOf(d),
        });
        if (data) await refresh(data);
        toast.success('Saved.');
      } else {
        const { data } = await api.fetch.POST(LIST, {
          body: { ...termsOf(d), slug: d.slug.trim() || null },
        });
        if (data) {
          await refresh(data);
          toast.success('Product saved as a draft.');
          router.push(`/staff/store/${data.id}`);
        }
      }
    } catch (e) {
      if (isApiError(e) && e.isValidation) setErrors(e.fieldErrors);
      else if (isApiError(e) && e.code === 'commerce.slug_taken')
        setErrors({ slug: [userMessage(e)] });
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function act(action: Action) {
    if (!p) return;
    try {
      const { data } = await api.fetch.POST(`${DETAIL}/${action}`, {
        params: { path: { id: p.id } },
      });
      if (data) await refresh(data);
      toast.success(ACTION_DONE[action]);
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  const blocked = d.papers.filter((x) => !x.sellable);
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <PageHeader
        title={p ? p.title : 'New product'}
        description={
          p
            ? `/exams/${p.slug}${p.listedAt ? ` · in the store since ${formatDate(p.listedAt)}` : ''}`
            : 'It stays a draft until you put it in the store.'
        }
        actions={
          p ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={PRODUCT_STATUS[p.status].tone}>
                {PRODUCT_STATUS[p.status].label}
              </StatusPill>
              {p.status === 'Draft' || p.status === 'Unlisted' ? (
                <Button onClick={() => void act('list').catch(() => undefined)}>
                  Put in the store
                </Button>
              ) : null}
              {p.status === 'Listed' ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      void act(p.isFeatured ? 'unfeature' : 'feature').catch(() => undefined)
                    }
                  >
                    {p.isFeatured ? 'Stop featuring' : 'Feature'}
                  </Button>
                  <Button
                    variant="neutral"
                    onClick={() => void act('unlist').catch(() => undefined)}
                  >
                    Unlist
                  </Button>
                </>
              ) : null}
              {p.status !== 'Retired' && p.status !== 'Draft' ? (
                <Button variant="destructive" onClick={() => setConfirmRetire(true)}>
                  Retire
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />
      {p ? (
        <ConfirmDialog
          open={confirmRetire}
          onOpenChange={setConfirmRetire}
          title={`Retire ${p.title}?`}
          description="It can no longer be bought, and it can't be put back. People who bought it keep their papers."
          confirmLabel="Retire"
          cancelLabel="Keep selling"
          tone="destructive"
          onConfirm={() => act('retire')}
        />
      ) : null}
      {p?.status === 'Retired' ? (
        <Alert tone="info" title="Retired">
          It can&apos;t be bought or changed. Buyers keep their papers.
        </Alert>
      ) : p?.status === 'Listed' ? (
        <Alert tone="info" title="In the store">
          Changes apply to new purchases. Buyers keep the papers they bought.
        </Alert>
      ) : null}
      {blocked.length > 0 ? (
        <Alert tone="warning" title="Some papers can't be sold yet">
          {blocked.map((x) => (
            <span key={x.id} className="block">
              {x.title}: {x.problems.join(' ')}
            </span>
          ))}
        </Alert>
      ) : null}

      <fieldset disabled={!editable || busy} className="flex flex-col gap-5">
        <Card>
          <CardHeader title="Details" />
          <CardBody className="flex flex-col gap-4">
            <Field label="Title" required error={error('title')}>
              <Input
                value={d.title}
                maxLength={120}
                onChange={(e) => set({ title: e.target.value })}
              />
            </Field>
            {!p ? (
              <Field
                label="Web address"
                hint="Optional: made from the title if left blank. Lowercase letters, digits and hyphens. It never changes."
                error={error('slug')}
                className="max-w-md"
              >
                <Input value={d.slug} onChange={(e) => set({ slug: e.target.value })} />
              </Field>
            ) : null}
            <Field
              label="Description"
              hint="Shown on the product page."
              error={error('description')}
            >
              <Textarea
                value={d.description}
                maxLength={2000}
                onChange={(e) => set({ description: e.target.value })}
              />
            </Field>
            <Field label="Kind" error={error('kind')} className="max-w-xs">
              <Select
                options={(Object.keys(PRODUCT_KINDS) as ProductKind[]).map((k) => ({
                  value: k,
                  label: PRODUCT_KINDS[k],
                }))}
                value={d.kind}
                onValueChange={(v) => set({ kind: v as ProductKind })}
              />
            </Field>
          </CardBody>
        </Card>

        <PapersCard
          papers={d.papers}
          single={d.kind === 'Paper'}
          error={error('paperIds')}
          onChange={(papers) => set({ papers })}
        />

        <Card>
          <CardHeader title="Price" description="Whole shillings." />
          <CardBody className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Price (KES)" required error={error('price')}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={d.price}
                  onChange={(e) => set({ price: e.target.value })}
                />
              </Field>
              <Field
                label="Sale price (KES)"
                hint="Optional, below the price."
                error={error('salePrice')}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={d.salePrice}
                  onChange={(e) => set({ salePrice: e.target.value })}
                />
              </Field>
              <Field
                label="Sale starts"
                hint="Kenya time. Blank: now."
                error={error('saleStartsAt')}
              >
                <Input
                  type="datetime-local"
                  value={d.saleStartsAt}
                  onChange={(e) => set({ saleStartsAt: e.target.value })}
                />
              </Field>
              <Field
                label="Sale ends"
                hint="Kenya time. Blank: no end."
                error={error('saleEndsAt')}
              >
                <Input
                  type="datetime-local"
                  value={d.saleEndsAt}
                  onChange={(e) => set({ saleEndsAt: e.target.value })}
                />
              </Field>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Copies and preview" />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Free preview pages"
              hint="1 to 3: cover and instructions."
              error={error('previewPages')}
            >
              <Input
                type="number"
                min={1}
                max={3}
                value={d.previewPages}
                onChange={(e) => set({ previewPages: e.target.value })}
              />
            </Field>
            <Field
              label="Downloads per buyer"
              hint="1 to 20 per paper. Viewing is unlimited."
              error={error('downloadLimit')}
            >
              <Input
                type="number"
                min={1}
                max={20}
                value={d.downloadLimit}
                onChange={(e) => set({ downloadLimit: e.target.value })}
              />
            </Field>
            <Field label="Link lasts (minutes)" hint="5 to 60." error={error('linkMinutes')}>
              <Input
                type="number"
                min={5}
                max={60}
                value={d.linkMinutes}
                onChange={(e) => set({ linkMinutes: e.target.value })}
              />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Marking schemes"
            description="For papers that have one. Buyers ask for it from their papers."
          />
          <CardBody className="flex flex-col gap-4">
            <RadioGroup
              aria-label="Marking schemes"
              value={d.schemes}
              onValueChange={(v) => set({ schemes: v as Draft['schemes'] })}
              options={[
                {
                  value: 'included',
                  label: 'Included',
                  description: 'Released to every buyer as soon as they ask.',
                },
                {
                  value: 'request',
                  label: 'On request',
                  description:
                    'Guardians and verified teachers get it at once; other buyers after a review a day later. Optionally priced.',
                },
              ]}
            />
            {d.schemes === 'request' ? (
              <Field
                label="Marking-scheme price (KES)"
                hint="Optional. Blank: free once approved."
                error={error('markingSchemePrice')}
                className="max-w-xs"
              >
                <Input
                  type="number"
                  min={1}
                  value={d.schemePrice}
                  onChange={(e) => set({ schemePrice: e.target.value })}
                />
              </Field>
            ) : null}
          </CardBody>
        </Card>

        {editable ? (
          <div>
            <Button loading={busy} onClick={() => void save()}>
              {p ? 'Save changes' : 'Save as draft'}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </div>
  );
}

/** The papers in a product, and finding published papers to add. */
function PapersCard({
  papers,
  single,
  error,
  onChange,
}: {
  papers: PaperChoice[];
  single: boolean;
  error?: string;
  onChange: (papers: PaperChoice[]) => void;
}) {
  const api = useApi();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState<string | null>(null);
  const found = api.query.useQuery(
    'get',
    '/api/v1/admin/store/papers',
    { params: { query: { search: search ?? undefined } } },
    { enabled: search !== null }
  );
  const chosen = new Set(papers.map((p) => p.id));

  function add(s: Sellable) {
    const choice = {
      id: s.id,
      reference: s.reference,
      title: s.title,
      sellable: s.sellable,
      problems: s.problems,
    };
    onChange(single ? [choice] : [...papers, choice]);
  }

  return (
    <Card>
      <CardHeader
        title={single ? 'The paper' : 'Papers in the bundle'}
        description={
          single
            ? 'One published past paper or exam.'
            : 'From 2 to 60 published past papers and exams.'
        }
      />
      <CardBody className="flex flex-col gap-4">
        {papers.length > 0 ? (
          <ul
            className="divide-line border-line flex flex-col divide-y rounded-md border"
            aria-label="Chosen papers"
          >
            {papers.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0">
                  <span className="text-body text-ink">{p.title}</span>
                  <span className="text-body-s text-ink-3 ml-2 font-mono">{p.reference}</span>
                  {!p.sellable ? (
                    <Badge tone="warning" className="ml-2">
                      Can&apos;t be sold yet
                    </Badge>
                  ) : null}
                </span>
                <IconButton
                  label={`Remove ${p.title}`}
                  icon={<X aria-hidden="true" />}
                  size="sm"
                  onClick={() => onChange(papers.filter((x) => x.id !== p.id))}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-s text-ink-2">No papers chosen yet.</p>
        )}
        {error ? (
          <p className="text-body-s text-danger font-semibold" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <Field
            label="Find papers"
            hint="By title or reference, e.g. R000123."
            className="min-w-64 flex-1"
          >
            <Input
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setSearch(draft.trim());
                }
              }}
            />
          </Field>
          <Button
            variant="secondary"
            leadingIcon={<Search aria-hidden="true" />}
            onClick={() => setSearch(draft.trim())}
          >
            Find
          </Button>
        </div>
        {search !== null ? (
          found.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : found.isError ? (
            <ErrorState error={found.error} onRetry={() => void found.refetch()} />
          ) : found.data.length === 0 ? (
            <p className="text-body-s text-ink-2">No published past paper or exam matches.</p>
          ) : (
            <ul className="flex flex-col gap-1" aria-label="Papers found">
              {found.data.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body-s">
                    {s.title} <span className="text-ink-3 font-mono">{s.reference}</span>
                    {!s.sellable ? (
                      <span className="text-warning"> · {s.problems.join(' ')}</span>
                    ) : null}
                  </span>
                  <Checkbox
                    label={chosen.has(s.id) ? 'Chosen' : 'Choose'}
                    aria-label={`${chosen.has(s.id) ? 'Remove' : 'Choose'} ${s.title}`}
                    checked={chosen.has(s.id)}
                    onCheckedChange={(on) =>
                      on ? add(s) : onChange(papers.filter((x) => x.id !== s.id))
                    }
                  />
                </li>
              ))}
            </ul>
          )
        ) : null}
      </CardBody>
    </Card>
  );
}
