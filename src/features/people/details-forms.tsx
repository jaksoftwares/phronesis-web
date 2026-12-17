'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Combobox } from '@/components/ui/combobox';
import { Alert, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/ui/states';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import {
  useReferenceData,
  type GuardianProfile,
  type LearnerProfile,
  type ReferenceData,
} from './reference';

export type Errors = Record<string, string | undefined>;

/** Field errors from the API, keyed as the form names them. */
export function serverErrors(error: unknown): { fields: Errors; message: string | null } {
  if (!isApiError(error)) return { fields: {}, message: userMessage(error) };
  const fields: Errors = {};
  for (const [key, messages] of Object.entries(error.fieldErrors)) fields[key] = messages[0];
  return { fields, message: Object.keys(fields).length > 0 ? null : error.message };
}

export function todayInKenya(): string {
  return new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
}

export function CountyField({
  data,
  value,
  onChange,
  error,
  hint = 'Where you live.',
}: {
  data: ReferenceData;
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
  hint?: string;
}) {
  return (
    <Field label="County" hint={hint} error={error} required>
      <Combobox
        options={data.counties.map((c) => ({ value: String(c.code), label: c.name }))}
        value={value}
        onValueChange={onChange}
        placeholder="Choose your county…"
        searchPlaceholder="Search counties…"
        emptyText="No county matches."
      />
    </Field>
  );
}

export function WithReference({
  children,
}: {
  children: (data: ReferenceData) => React.ReactNode;
}) {
  const reference = useReferenceData();
  if (reference.isPending) return <Skeleton className="h-64 w-full" />;
  if (reference.isError)
    return <ErrorState error={reference.error} onRetry={() => void reference.refetch()} />;
  return children(reference.data);
}

/** Date of birth, grade, subjects and county. Used at onboarding and on the account page. */
export function LearnerDetailsForm({
  initial,
  submitLabel,
  onSaved,
  onCancel,
}: {
  initial?: LearnerProfile;
  submitLabel: string;
  onSaved: (profile: LearnerProfile) => void;
  onCancel?: () => void;
}) {
  return (
    <WithReference>
      {(data) => (
        <LearnerFields
          data={data}
          initial={initial}
          submitLabel={submitLabel}
          onSaved={onSaved}
          onCancel={onCancel}
        />
      )}
    </WithReference>
  );
}

function LearnerFields({
  data,
  initial,
  submitLabel,
  onSaved,
  onCancel,
}: {
  data: ReferenceData;
  initial?: LearnerProfile;
  submitLabel: string;
  onSaved: (profile: LearnerProfile) => void;
  onCancel?: () => void;
}) {
  const api = useApi();
  const [dateOfBirth, setDateOfBirth] = useState(initial?.dateOfBirth ?? '');
  const [grade, setGrade] = useState(initial ? String(initial.grade) : '');
  const [subjects, setSubjects] = useState<string[]>(initial ? [...initial.subjects] : []);
  const [county, setCounty] = useState<string | null>(initial ? String(initial.countyCode) : null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const offered = data.grades.find((g) => String(g.number) === grade)?.subjects ?? [];

  function chooseGrade(value: string) {
    setGrade(value);
    // Keep only subjects the new grade also offers.
    const next =
      data.grades.find((g) => String(g.number) === value)?.subjects.map((s) => s.code) ?? [];
    setSubjects((current) => current.filter((s) => next.includes(s)));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!dateOfBirth) found.dateOfBirth = 'Enter your date of birth.';
    if (!grade) found.grade = 'Choose your grade.';
    if (grade && subjects.length === 0) found.subjects = 'Choose at least one subject.';
    if (!county) found.countyCode = 'Choose your county.';
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const { data: saved } = await api.fetch.PUT('/api/v1/me/learner-profile', {
        body: { dateOfBirth, grade: Number(grade), countyCode: Number(county), subjects },
      });
      if (saved) onSaved(saved);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setErrors(fields);
      setFormError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert tone="danger" title="Your details weren't saved">
          {formError}
        </Alert>
      ) : null}
      <Field label="Date of birth" error={errors.dateOfBirth} required className="max-w-xs">
        <Input
          type="date"
          value={dateOfBirth}
          max={todayInKenya()}
          onChange={(e) => setDateOfBirth(e.target.value)}
        />
      </Field>
      <Field label="Grade" error={errors.grade} required className="max-w-xs">
        <Select
          options={data.grades.map((g) => ({ value: String(g.number), label: g.name }))}
          value={grade}
          onValueChange={chooseGrade}
          placeholder="Choose your grade…"
        />
      </Field>
      {offered.length > 0 ? (
        <fieldset
          className="flex flex-col gap-1"
          aria-describedby={errors.subjects ? 'subjects-error' : undefined}
        >
          <legend className="text-body-s text-ink mb-1 font-semibold">
            Subjects you study <span className="text-danger">*</span>
          </legend>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {offered.map((s) => (
              <Checkbox
                key={s.code}
                label={s.name}
                checked={subjects.includes(s.code)}
                onCheckedChange={(checked) =>
                  setSubjects((current) =>
                    checked === true ? [...current, s.code] : current.filter((c) => c !== s.code)
                  )
                }
              />
            ))}
          </div>
          {errors.subjects ? (
            <p id="subjects-error" className="text-body-s text-danger" role="alert">
              {errors.subjects}
            </p>
          ) : null}
        </fieldset>
      ) : null}
      <CountyField data={data} value={county} onChange={setCounty} error={errors.countyCode} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="tertiary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/** County and mobile number. Used at onboarding and on the account page. */
export function GuardianDetailsForm({
  initial,
  submitLabel,
  onSaved,
  onCancel,
}: {
  initial?: GuardianProfile;
  submitLabel: string;
  onSaved: (profile: GuardianProfile) => void;
  onCancel?: () => void;
}) {
  return (
    <WithReference>
      {(data) => (
        <GuardianFields
          data={data}
          initial={initial}
          submitLabel={submitLabel}
          onSaved={onSaved}
          onCancel={onCancel}
        />
      )}
    </WithReference>
  );
}

function GuardianFields({
  data,
  initial,
  submitLabel,
  onSaved,
  onCancel,
}: {
  data: ReferenceData;
  initial?: GuardianProfile;
  submitLabel: string;
  onSaved: (profile: GuardianProfile) => void;
  onCancel?: () => void;
}) {
  const api = useApi();
  const [county, setCounty] = useState<string | null>(initial ? String(initial.countyCode) : null);
  const [phone, setPhone] = useState(initial?.phoneNumber ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!county) found.countyCode = 'Choose your county.';
    if (!phone.trim()) found.phoneNumber = 'Enter your mobile number.';
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const { data: saved } = await api.fetch.PUT('/api/v1/me/guardian-profile', {
        body: { countyCode: Number(county), phoneNumber: phone.trim() },
      });
      if (saved) onSaved(saved);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setErrors(fields);
      setFormError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert tone="danger" title="Your details weren't saved">
          {formError}
        </Alert>
      ) : null}
      <CountyField data={data} value={county} onChange={setCounty} error={errors.countyCode} />
      <Field
        label="Mobile number"
        hint="A Kenyan number, e.g. 0712 345 678. Used for M-PESA payments and urgent messages."
        error={errors.phoneNumber}
        required
        className="max-w-sm"
      >
        <Input
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="tertiary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
