'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { useReferenceData } from '@/features/people/reference';
import { isApiError, userMessage, type FieldErrors } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatKes } from '@/lib/format';
import { FeesCard } from './fees';

type PlanView = components['schemas']['PlanView'];
type Audience = components['schemas']['PlanAudience'];
type PlanStatus = components['schemas']['PlanStatus'];
type Grant = components['schemas']['PlanEntitlement'];

const ANY = 'any';
const DETAIL = '/api/v1/admin/plans/{id}';

/** What a plan can grant (the API's entitlement catalogue), with who may be granted it. */
export const GRANTS: readonly {
  key: string;
  audience: Audience;
  label: string;
  hint: string;
  counted?: boolean;
  gradeScoped?: boolean;
}[] = [
  {
    key: 'content.premium',
    audience: 'Learner',
    label: 'Premium learning resources',
    hint: 'Every premium note, video and paper in the library. Optionally only some grades.',
    gradeScoped: true,
  },
  {
    key: 'assessment.mock_exams',
    audience: 'Learner',
    label: 'Mock exams',
    hint: 'Mock exams in the assessment library.',
  },
  {
    key: 'class.session_credits',
    audience: 'Learner',
    label: 'Live session credits',
    hint: 'One-to-one live sessions, used up as they are booked (from Phase 8).',
    counted: true,
  },
  {
    key: 'class.group_access',
    audience: 'Learner',
    label: 'Group classes',
    hint: 'Joining group live classes (from Phase 8).',
  },
  {
    key: 'teacher.arena_access',
    audience: 'Teacher',
    label: 'Teacher Arena licence',
    hint: 'An active teacher may teach and contribute while it lasts.',
  },
];

const UNITS = [
  { value: 'H', label: 'Hours', max: 72 },
  { value: 'D', label: 'Days', max: 90 },
  { value: 'W', label: 'Weeks', max: 52 },
  { value: 'M', label: 'Months', max: 24 },
  { value: 'Y', label: 'Years', max: 3 },
] as const;

const STATUS: Record<PlanStatus, { label: string; tone: 'neutral' | 'success' | 'warning' }> = {
  Draft: { label: 'Draft', tone: 'neutral' },
  OnSale: { label: 'On sale', tone: 'success' },
  Withdrawn: { label: 'Withdrawn', tone: 'warning' },
};

/** "1 month", "3 days", "1 hour" from an ISO-8601 duration with one unit. */
export function durationLabel(iso: string): string {
  const hours = /^PT(\d+)H$/.exec(iso);
  const other = /^P(\d+)([DWMY])$/.exec(iso);
  const n = Number(hours?.[1] ?? other?.[1]);
  const unit = hours
    ? 'hour'
    : ({ D: 'day', W: 'week', M: 'month', Y: 'year' } as const)[
        other?.[2] as 'D' | 'W' | 'M' | 'Y'
      ];
  if (!unit || !Number.isFinite(n)) return iso;
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** "Live session credits: 4", "Premium learning resources (Grades 7, 8)". */
export function grantLabel(g: Pick<Grant, 'key' | 'quantity' | 'grades'>): string {
  const known = GRANTS.find((k) => k.key === g.key);
  const label = known?.label ?? g.key;
  if (g.quantity != null) return `${label}: ${Number(g.quantity)}`;
  if (g.grades && g.grades.length > 0)
    return `${label} (Grades ${g.grades.map(Number).join(', ')})`;
  return label;
}

/** Staff Console → Plans: what people can buy, drafts and withdrawn plans included. */
export function PlansList() {
  const api = useApi();
  const [audience, setAudience] = useState(ANY);
  const [status, setStatus] = useState(ANY);
  const plans = api.query.useQuery('get', '/api/v1/admin/plans', {
    params: {
      query: {
        audience: audience === ANY ? undefined : (audience as Audience),
        status: status === ANY ? undefined : (status as PlanStatus),
      },
    },
  });

  const columns: readonly Column<PlanView>[] = [
    {
      key: 'name',
      header: 'Plan',
      cell: (p) => (
        <div className="flex flex-col">
          <NextLink
            href={`/staff/plans/${p.id}`}
            className="text-crimson font-semibold hover:underline"
          >
            {p.name}
          </NextLink>
          <span className="text-body-s text-ink-3 font-mono">{p.code}</span>
        </div>
      ),
    },
    {
      key: 'audience',
      header: 'For',
      cell: (p) => (p.audience === 'Learner' ? 'Learners' : 'Teachers'),
    },
    {
      key: 'price',
      header: 'Price',
      cell: (p) => <span className="whitespace-nowrap tabular-nums">{formatKes(p.price)}</span>,
    },
    { key: 'length', header: 'Length', cell: (p) => durationLabel(p.duration) },
    {
      key: 'grants',
      header: 'Grants',
      cell: (p) => (
        <ul className="text-body-s text-ink-2">
          {p.entitlements.map((g) => (
            <li key={g.key}>{grantLabel(g)}</li>
          ))}
        </ul>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (p) => <StatusPill tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusPill>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Plans"
        description="What learners and teachers can buy: price, length and what each plan grants. Changing a plan never changes what someone already bought."
        actions={
          <Button asChild>
            <NextLink href="/staff/plans/new">
              <Plus aria-hidden="true" className="size-4" /> New plan
            </NextLink>
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap gap-4">
        <Field label="For" className="w-44">
          <Select
            options={[
              { value: ANY, label: 'Everyone' },
              { value: 'Learner', label: 'Learners' },
              { value: 'Teacher', label: 'Teachers' },
            ]}
            value={audience}
            onValueChange={setAudience}
          />
        </Field>
        <Field label="Status" className="w-44">
          <Select
            options={[
              { value: ANY, label: 'Any status' },
              ...(Object.keys(STATUS) as PlanStatus[]).map((s) => ({
                value: s,
                label: STATUS[s].label,
              })),
            ]}
            value={status}
            onValueChange={setStatus}
          />
        </Field>
      </div>
      <DataTable
        caption="Plans"
        captionHidden
        columns={columns}
        rows={plans.data}
        rowKey={(p) => p.id}
        loading={plans.isPending}
        error={plans.isError ? plans.error : undefined}
        onRetry={() => void plans.refetch()}
        empty={
          <EmptyState
            title={audience !== ANY || status !== ANY ? 'No plan matches' : 'No plans yet'}
          >
            {audience !== ANY || status !== ANY
              ? 'Try another filter.'
              : 'Set up the first plan. It stays a draft until you put it on sale.'}
          </EmptyState>
        }
      />
      <FeesCard />
    </>
  );
}

interface Draft {
  code: string;
  audience: Audience;
  name: string;
  description: string;
  price: string;
  amount: string;
  unit: string;
  sortOrder: string;
  grants: Record<string, { on: boolean; quantity: string; grades: number[] }>;
}

function draftOf(p?: PlanView): Draft {
  const hours = p ? /^PT(\d+)H$/.exec(p.duration) : null;
  const other = p ? /^P(\d+)([DWMY])$/.exec(p.duration) : null;
  const grants: Draft['grants'] = {};
  for (const k of GRANTS) {
    const g = p?.entitlements.find((e) => e.key === k.key);
    grants[k.key] = {
      on: g != null,
      quantity: g?.quantity != null ? String(Number(g.quantity)) : '',
      grades: (g?.grades ?? []).map(Number),
    };
  }
  return {
    code: p?.code ?? '',
    audience: p?.audience ?? 'Learner',
    name: p?.name ?? '',
    description: p?.description ?? '',
    price: p ? String(Number(p.price)) : '',
    amount: hours?.[1] ?? other?.[1] ?? '1',
    unit: hours ? 'H' : (other?.[2] ?? 'M'),
    sortOrder: p ? String(Number(p.sortOrder)) : '0',
    grants,
  };
}

function termsOf(d: Draft) {
  const duration = d.unit === 'H' ? `PT${d.amount}H` : `P${d.amount}${d.unit}`;
  const entitlements = GRANTS.filter((k) => k.audience === d.audience && d.grants[k.key]?.on).map(
    (k) => {
      const g = d.grants[k.key]!;
      return {
        key: k.key,
        quantity: k.counted ? Number(g.quantity) || null : null,
        grades: k.gradeScoped && g.grades.length > 0 ? g.grades : null,
      };
    }
  );
  return {
    name: d.name,
    description: d.description.trim() || null,
    price: Number(d.price) || 0,
    duration,
    entitlements,
    sortOrder: Number(d.sortOrder) || 0,
  };
}

/** Staff Console → Plans → one plan, or a new one. */
export function PlanEditor({ id }: { id?: string }) {
  const api = useApi();
  const plan = api.query.useQuery(
    'get',
    DETAIL,
    { params: { path: { id: id ?? '' } } },
    { enabled: id != null }
  );
  const crumbs = (
    <Breadcrumbs
      className="mb-3"
      items={[{ label: 'Plans', href: '/staff/plans' }, { label: id ? 'Plan' : 'New plan' }]}
    />
  );
  if (id && plan.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (id && plan.isError)
    return (
      <>
        {crumbs}
        <ErrorState error={plan.error} onRetry={() => void plan.refetch()} />
      </>
    );
  const p = id ? plan.data : undefined;
  return (
    <>
      {crumbs}
      <Editor key={p ? `${p.id}-${p.status}-${p.price}-${p.duration}` : 'new'} plan={p} />
    </>
  );
}

function Editor({ plan: p }: { plan?: PlanView }) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reference = useReferenceData();
  const [d, setD] = useState<Draft>(() => draftOf(p));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'offer' | 'withdraw' | null>(null);
  const editable = p?.status !== 'Withdrawn';
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setGrant = (key: string, patch: Partial<Draft['grants'][string]>) =>
    setD((x) => ({ ...x, grants: { ...x.grants, [key]: { ...x.grants[key]!, ...patch } } }));
  const unit = UNITS.find((u) => u.value === d.unit) ?? UNITS[3];
  const error = (key: string) => errors[key]?.join(' ');

  async function refreshList(updated: PlanView) {
    queryClient.setQueryData(
      api.query.queryOptions('get', DETAIL, { params: { path: { id: updated.id } } }).queryKey,
      updated
    );
    await queryClient.invalidateQueries({
      queryKey: api.query.queryOptions('get', '/api/v1/admin/plans').queryKey.slice(0, 2),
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
        if (data) await refreshList(data);
        toast.success('Saved.');
      } else {
        const { data } = await api.fetch.POST('/api/v1/admin/plans', {
          body: { code: d.code.trim(), audience: d.audience, ...termsOf(d) },
        });
        if (data) {
          await refreshList(data);
          toast.success('Plan saved as a draft.');
          router.push(`/staff/plans/${data.id}`);
        }
      }
    } catch (e) {
      if (isApiError(e) && e.isValidation) setErrors(e.fieldErrors);
      else if (isApiError(e) && e.code === 'commerce.plan_code_taken')
        setErrors({ code: [userMessage(e)] });
      else toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function act(action: 'offer' | 'withdraw') {
    if (!p) return;
    try {
      const { data } = await api.fetch.POST(`${DETAIL}/${action}`, {
        params: { path: { id: p.id } },
      });
      if (data) await refreshList(data);
      toast.success(action === 'offer' ? 'The plan is on sale.' : 'The plan is withdrawn.');
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  const grades = reference.data?.grades ?? [];
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <PageHeader
        title={p ? p.name : 'New plan'}
        description={
          p
            ? `${p.code} · ${p.audience === 'Learner' ? 'for learners' : 'for teachers'}${
                p.offeredAt ? ` · on sale since ${formatDate(p.offeredAt)}` : ''
              }`
            : 'It stays a draft until you put it on sale.'
        }
        actions={
          p ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusPill>
              {p.status === 'Draft' ? (
                <Button onClick={() => setConfirm('offer')}>Put on sale</Button>
              ) : null}
              {p.status !== 'Withdrawn' ? (
                <Button variant="destructive" onClick={() => setConfirm('withdraw')}>
                  Withdraw
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />
      {p?.status === 'Withdrawn' ? (
        <Alert tone="info" title="Withdrawn">
          It can&apos;t be bought or changed. Subscriptions already bought run to their end.
        </Alert>
      ) : p?.status === 'OnSale' ? (
        <Alert tone="info" title="On sale">
          Changes apply to new purchases only. People who already bought keep their terms.
        </Alert>
      ) : null}

      <Card>
        <CardHeader title="Details" />
        <CardBody className="flex flex-col gap-4">
          {!p ? (
            <>
              <Field
                label="Code"
                hint="Lowercase letters, digits and hyphens, e.g. learner-month. It never changes."
                error={error('code')}
                required
                className="max-w-sm"
              >
                <Input value={d.code} onChange={(e) => set({ code: e.target.value })} />
              </Field>
              <RadioGroup
                aria-label="Who the plan is for"
                value={d.audience}
                onValueChange={(v) => set({ audience: v as Audience })}
                options={[
                  {
                    value: 'Learner',
                    label: 'Learners',
                    description: 'Learning plans, bought by learners or their guardians.',
                  },
                  {
                    value: 'Teacher',
                    label: 'Teachers',
                    description: 'The Teacher Arena licence.',
                  },
                ]}
              />
            </>
          ) : null}
          <Field label="Name" error={error('name')} required className="max-w-md">
            <Input
              value={d.name}
              maxLength={80}
              disabled={!editable}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field
            label="Description"
            optionalText="optional"
            hint="Shown in the plan comparison. Up to 500 characters."
            error={error('description')}
          >
            <Textarea
              rows={3}
              maxLength={500}
              value={d.description}
              disabled={!editable}
              onChange={(e) => set({ description: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap gap-4">
            <Field
              label="Price (KES)"
              hint="Whole shillings"
              error={error('price')}
              required
              className="w-40"
            >
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={d.price}
                disabled={!editable}
                onChange={(e) => set({ price: e.target.value })}
              />
            </Field>
            <Field label="Length" error={error('duration')} required className="w-28">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={unit.max}
                value={d.amount}
                disabled={!editable}
                onChange={(e) => set({ amount: e.target.value })}
              />
            </Field>
            <Field label="Unit" className="w-36">
              <Select
                options={UNITS.map((u) => ({ value: u.value, label: u.label }))}
                value={d.unit}
                disabled={!editable}
                onValueChange={(v) => set({ unit: v })}
              />
            </Field>
            <Field
              label="Position"
              hint="Lower comes first in the comparison"
              error={error('sortOrder')}
              className="w-40"
            >
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                value={d.sortOrder}
                disabled={!editable}
                onChange={(e) => set({ sortOrder: e.target.value })}
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="What it grants"
          description="Access checks ask what someone holds now, not whether they paid."
        />
        <CardBody className="flex flex-col gap-2">
          {error('entitlements') ? (
            <p className="text-body-s text-danger" role="alert">
              {error('entitlements')}
            </p>
          ) : null}
          {GRANTS.filter((k) => k.audience === d.audience).map((k) => {
            const g = d.grants[k.key]!;
            return (
              <div key={k.key} className="border-line border-b pb-3 last:border-b-0">
                <Checkbox
                  label={k.label}
                  description={k.hint}
                  checked={g.on}
                  disabled={!editable}
                  onCheckedChange={(c) => setGrant(k.key, { on: c === true })}
                />
                {g.on && k.counted ? (
                  <Field label="How many" required className="ml-8 w-32">
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={1000}
                      value={g.quantity}
                      disabled={!editable}
                      onChange={(e) => setGrant(k.key, { quantity: e.target.value })}
                    />
                  </Field>
                ) : null}
                {g.on && k.gradeScoped ? (
                  <fieldset className="ml-8">
                    <legend className="text-body-s text-ink-2">
                      Only these grades (leave all unticked for every grade)
                    </legend>
                    <div className="flex flex-wrap gap-x-4">
                      {grades.map((gr) => {
                        const n = Number(gr.number);
                        return (
                          <Checkbox
                            key={n}
                            label={gr.name}
                            checked={g.grades.includes(n)}
                            disabled={!editable}
                            onCheckedChange={(c) =>
                              setGrant(k.key, {
                                grades:
                                  c === true ? [...g.grades, n] : g.grades.filter((x) => x !== n),
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  </fieldset>
                ) : null}
              </div>
            );
          })}
        </CardBody>
      </Card>

      {editable ? (
        <div>
          <Button loading={busy} onClick={() => void save()}>
            {p ? 'Save changes' : 'Save as draft'}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm != null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === 'offer' ? 'Put this plan on sale?' : 'Withdraw this plan?'}
        description={
          confirm === 'offer'
            ? `It appears in the plan comparison at ${p ? formatKes(p.price) : ''} once plans are released. Save any changes first.`
            : 'Nobody can buy it any more, and it can’t be changed again. Subscriptions already bought run to their end.'
        }
        confirmLabel={confirm === 'offer' ? 'Put on sale' : 'Withdraw'}
        tone={confirm === 'withdraw' ? 'destructive' : 'default'}
        onConfirm={() => act(confirm!)}
      />
    </div>
  );
}
