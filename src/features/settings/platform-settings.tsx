'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { serverErrors } from '@/features/people/details-forms';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { LastChanged } from './last-changed';

type Setting = components['schemas']['SettingView'];
type Organisation = components['schemas']['OrganisationView'];

const SETTINGS = '/api/v1/admin/settings';
const ORGANISATION = '/api/v1/admin/organisation';

/** Staff Console → Settings: numbers the platform works by, each within its limits. */
export function PlatformSettings() {
  const api = useApi();
  const queryClient = useQueryClient();
  const settings = api.query.useQuery('get', SETTINGS);
  const groups = [...new Set(settings.data?.map((s) => s.group))];

  function store(changed: Setting | undefined) {
    if (!changed) return;
    queryClient.setQueryData(
      api.query.queryOptions('get', SETTINGS).queryKey,
      (all: Setting[] | undefined) => all?.map((s) => (s.key === changed.key ? changed : s))
    );
    // The clean-up page counts records by these periods.
    void queryClient.invalidateQueries({ queryKey: ['get', '/api/v1/admin/retention'] });
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Each change takes effect at once and is recorded in the audit trail with your name."
      />
      {settings.isPending ? (
        <Skeleton className="h-96 w-full max-w-3xl" />
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <div className="flex max-w-3xl flex-col gap-6">
          {groups.map((group) => (
            <Card key={group}>
              <CardHeader title={group} />
              <CardBody className="divide-line flex flex-col divide-y py-0">
                {settings.data
                  .filter((s) => s.group === group)
                  .map((s) => (
                    <SettingRow
                      // A new value from the API starts the field again.
                      key={`${s.key}:${String(s.value)}`}
                      setting={s}
                      onSaved={store}
                    />
                  ))}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function SettingRow({
  setting: s,
  onSaved,
}: {
  setting: Setting;
  onSaved: (s: Setting | undefined) => void;
}) {
  const api = useApi();
  const [value, setValue] = useState(String(s.value));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'reset' | null>(null);
  const [min, max, standard] = [Number(s.min), Number(s.max), Number(s.default)];
  const params = { path: { key: s.key } };

  async function save(event: FormEvent) {
    event.preventDefault();
    const n = Number(value);
    if (value.trim() === '' || !Number.isInteger(n) || n < min || n > max)
      return setError(`Enter a whole number from ${min} to ${max}.`);
    setBusy('save');
    try {
      const { data } = await api.fetch.PUT(`${SETTINGS}/{key}`, { params, body: { value: n } });
      toast.success(`${s.name} changed`);
      onSaved(data);
      setError(null);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setError(fields.value ?? message ?? userMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setBusy('reset');
    try {
      const { data } = await api.fetch.DELETE(`${SETTINGS}/{key}`, { params });
      toast.success(`${s.name} put back to ${standard} ${s.unit}`);
      onSaved(data);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const changed = value !== String(s.value);
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-2 py-4">
      <Field label={s.name} hint={s.description} error={error}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-24">
            <Input
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              step={1}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <span className="text-body text-ink-2">{s.unit}</span>
          {changed ? (
            <Button type="submit" size="sm" loading={busy === 'save'} aria-label={`Save ${s.name}`}>
              Save
            </Button>
          ) : null}
          {!s.isDefault && !changed ? (
            <Button
              variant="tertiary"
              size="sm"
              loading={busy === 'reset'}
              onClick={() => void reset()}
              aria-label={`Put ${s.name} back to ${standard} ${s.unit}`}
            >
              Put back to {standard} {s.unit}
            </Button>
          ) : null}
        </div>
      </Field>
      <p className="text-body-s text-ink-3">
        From {min} to {max}. {s.isDefault ? 'This is the usual value.' : `Usually ${standard}.`}
      </p>
      <LastChanged at={s.changedAt} by={s.changedBy} />
    </form>
  );
}

type OrganisationField = 'name' | 'legalName' | 'kraPin' | 'email' | 'phone' | 'address';

const FIELDS: readonly {
  key: OrganisationField;
  label: string;
  hint: string;
  max: number;
}[] = [
  { key: 'name', label: 'Name', hint: 'What people know the organisation by.', max: 40 },
  {
    key: 'legalName',
    label: 'Registered name',
    hint: 'If it differs from the name. Printed on invoices and receipts.',
    max: 100,
  },
  {
    key: 'kraPin',
    label: 'KRA PIN',
    hint: 'For example P051234567X. Printed on invoices.',
    max: 11,
  },
  { key: 'email', label: 'Contact email', hint: 'Anyone may see it.', max: 254 },
  {
    key: 'phone',
    label: 'Contact phone',
    hint: 'A Kenyan mobile number. Anyone may see it.',
    max: 20,
  },
  { key: 'address', label: 'Address', hint: 'Anyone may see it.', max: 160 },
];

/** Staff Console → Organisation: what is printed on emails, invoices and receipts. */
export function OrganisationSettings() {
  const api = useApi();
  const organisation = api.query.useQuery('get', ORGANISATION);
  return (
    <>
      <PageHeader
        title="Organisation details"
        description="Printed on emails, invoices and receipts made from now on. Ones already made stay as they are."
      />
      {organisation.isPending ? (
        <Skeleton className="h-96 w-full max-w-2xl" />
      ) : organisation.isError ? (
        <ErrorState error={organisation.error} onRetry={() => void organisation.refetch()} />
      ) : (
        <OrganisationForm key={organisation.data.changedAt} organisation={organisation.data} />
      )}
    </>
  );
}

function OrganisationForm({ organisation: o }: { organisation: Organisation }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<OrganisationField, string>>({
    name: o.name,
    legalName: o.legalName ?? '',
    kraPin: o.kraPin ?? '',
    email: o.email ?? '',
    phone: o.phone ?? '',
    address: o.address ?? '',
  });
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  async function save() {
    const given = (key: OrganisationField) => values[key].trim() || null;
    try {
      const { data } = await api.fetch.PUT(ORGANISATION, {
        body: {
          name: values.name.trim(),
          legalName: given('legalName'),
          kraPin: given('kraPin'),
          email: given('email'),
          phone: given('phone'),
          address: given('address'),
        },
      });
      setErrors({});
      setFailure(null);
      toast.success('Organisation details saved');
      queryClient.setQueryData(api.query.queryOptions('get', ORGANISATION).queryKey, data);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setErrors(fields);
      setFailure(message);
    }
  }

  const cleared = FIELDS.filter((f) => o[f.key] && !values[f.key].trim());
  return (
    <form
      noValidate
      className="flex max-w-2xl flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!values.name.trim())
          return setErrors({ name: 'Enter the name people know the organisation by.' });
        setAsking(true);
      }}
    >
      {failure ? <Alert tone="danger">{failure}</Alert> : null}
      {FIELDS.map((f) => {
        const props = {
          maxLength: f.max,
          value: values[f.key],
          onChange: (e: { target: { value: string } }) =>
            setValues({ ...values, [f.key]: e.target.value }),
        };
        return (
          <Field
            key={f.key}
            label={f.label}
            hint={f.hint}
            error={errors[f.key]}
            required={f.key === 'name'}
            optionalText="optional"
          >
            {f.key === 'address' ? (
              <Textarea rows={3} {...props} />
            ) : (
              <Input
                type={f.key === 'email' ? 'email' : f.key === 'phone' ? 'tel' : 'text'}
                {...props}
              />
            )}
          </Field>
        );
      })}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit">Save details</Button>
        <LastChanged at={o.changedAt} by={o.changedBy} />
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Save the organisation details?"
        description={
          <>
            They are used on every email, invoice and receipt from now on.
            {cleared.length > 0
              ? ` You have emptied: ${cleared.map((f) => f.label.toLowerCase()).join(', ')}.`
              : null}
          </>
        }
        confirmLabel="Save"
        onConfirm={save}
      />
    </form>
  );
}
