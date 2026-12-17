'use client';

import { Plus, Trash2 } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button, IconButton } from '@/components/ui/button';
import { Alert, Card, CardBody, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Stepper } from '@/components/ui/navigation';
import { ErrorState } from '@/components/ui/states';
import {
  CountyField,
  serverErrors,
  todayInKenya,
  WithReference,
  type Errors,
} from '@/features/people/details-forms';
import type { ReferenceData } from '@/features/people/reference';
import { useApi } from '@/lib/api/provider';
import {
  STEPS,
  useMyApplication,
  useStoreApplication,
  type TeacherApplication,
  type TeacherQualification,
} from './application';
import { NotEditable } from './not-editable';

export const MIN_BIO = 50;
export const MAX_BIO = 2000;
const MAX_QUALIFICATIONS = 10;

interface QualificationRow {
  key: number;
  title: string;
  institution: string;
  yearCompleted: string;
}

/** Step 1 of the application: who you are, how to reach you, your qualifications and experience. */
export function DetailsStep() {
  const application = useMyApplication();
  return (
    <>
      <PageHeader
        title="Your details"
        description="Reviewers use these to check your documents. Learners will later see your introduction."
      />
      <Stepper steps={STEPS.map((s) => s.label)} current={0} className="mb-6 max-w-xl" />
      {application.isPending ? (
        <Skeleton className="h-96 w-full max-w-2xl" />
      ) : application.isError ? (
        <ErrorState error={application.error} onRetry={() => void application.refetch()} />
      ) : !application.data.isEditable ? (
        <NotEditable />
      ) : (
        <WithReference>
          {(data) => <DetailsFields data={data} application={application.data} />}
        </WithReference>
      )}
    </>
  );
}

function DetailsFields({
  data,
  application,
}: {
  data: ReferenceData;
  application: TeacherApplication;
}) {
  const api = useApi();
  const router = useRouter();
  const store = useStoreApplication();
  const initial = application.details;
  const [dateOfBirth, setDateOfBirth] = useState(initial?.dateOfBirth ?? '');
  const [county, setCounty] = useState<string | null>(initial ? String(initial.countyCode) : null);
  const [phone, setPhone] = useState(initial?.phoneNumber ?? '');
  const [years, setYears] = useState(initial ? String(initial.yearsOfExperience) : '');
  const [tsc, setTsc] = useState(initial?.tscNumber ?? '');
  const [bio, setBio] = useState(initial?.bio ?? '');
  const [nextKey, setNextKey] = useState(1);
  const [rows, setRows] = useState<QualificationRow[]>(() =>
    (initial?.qualifications.length
      ? initial.qualifications
      : [{ title: '', institution: '', yearCompleted: '' }]
    ).map((q, i) => ({
      key: -i - 1,
      title: q.title,
      institution: q.institution,
      yearCompleted: String(q.yearCompleted),
    }))
  );
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function updateRow(key: number, change: Partial<QualificationRow>) {
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...change } : r)));
  }

  function addRow() {
    setRows((current) => [
      ...current,
      { key: nextKey, title: '', institution: '', yearCompleted: '' },
    ]);
    setNextKey((k) => k + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    const thisYear = Number(todayInKenya().slice(0, 4));
    if (!dateOfBirth) found.dateOfBirth = 'Enter your date of birth.';
    if (!county) found.countyCode = 'Choose your county.';
    if (!phone.trim()) found.phoneNumber = 'Enter your mobile number.';
    if (years.trim() === '' || !/^\d+$/.test(years.trim()) || Number(years) > 60)
      found.yearsOfExperience = 'Enter your years of teaching experience, from 0 to 60.';
    if (bio.trim().length < MIN_BIO)
      found.bio = `Write at least ${MIN_BIO} characters about your teaching: what you teach, where and how.`;
    rows.forEach((r, i) => {
      if (!r.title.trim()) found[`qualifications[${i}].title`] = 'Enter the qualification.';
      if (!r.institution.trim())
        found[`qualifications[${i}].institution`] = 'Enter where you studied.';
      const year = Number(r.yearCompleted);
      if (!/^\d{4}$/.test(r.yearCompleted.trim()) || year < 1950 || year > thisYear)
        found[`qualifications[${i}].yearCompleted`] = 'Enter the year you completed it.';
    });
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    const qualifications: TeacherQualification[] = rows.map((r) => ({
      title: r.title.trim(),
      institution: r.institution.trim(),
      yearCompleted: Number(r.yearCompleted),
    }));
    setBusy(true);
    try {
      const { data: saved } = await api.fetch.PUT('/api/v1/me/teacher-application/details', {
        body: {
          dateOfBirth,
          countyCode: Number(county),
          phoneNumber: phone.trim(),
          bio: bio.trim(),
          yearsOfExperience: Number(years),
          tscNumber: tsc.trim() || null,
          qualifications,
        },
      });
      if (saved) store(saved);
      router.push(STEPS[1].href);
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setErrors(fields);
      setFormError(message ?? (fields.qualifications ? fields.qualifications : null));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-6">
      {formError ? (
        <Alert tone="danger" title="Your details weren't saved">
          {formError}
        </Alert>
      ) : null}

      <Card>
        <CardBody className="flex flex-col gap-5">
          <h2 className="text-h4 text-ink font-semibold">About you</h2>
          <Field
            label="Date of birth"
            hint="Teachers must be 18 or older."
            error={errors.dateOfBirth}
            required
            className="max-w-xs"
          >
            <Input
              type="date"
              value={dateOfBirth}
              max={todayInKenya()}
              onChange={(e) => setDateOfBirth(e.target.value)}
            />
          </Field>
          <CountyField
            data={data}
            value={county}
            onChange={setCounty}
            error={errors.countyCode}
            hint="Where you live. Helps us match you with learners near you for in-person events."
          />
          <Field
            label="Mobile number"
            hint="A Kenyan number, e.g. 0712 345 678. We may call you about your application."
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
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex flex-col gap-5">
          <h2 className="text-h4 text-ink font-semibold">Your teaching</h2>
          <Field
            label="Years of teaching experience"
            error={errors.yearsOfExperience}
            required
            className="max-w-xs"
          >
            <Input inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value)} />
          </Field>
          <Field
            label="TSC number"
            optionalText="if registered"
            hint="Your Teachers Service Commission number. You'll upload the certificate in a later step."
            error={errors.tscNumber}
            className="max-w-xs"
          >
            <Input inputMode="numeric" value={tsc} onChange={(e) => setTsc(e.target.value)} />
          </Field>
          <Field
            label="Introduce yourself"
            hint={`What you teach, where you've taught and how you help learners. ${bio.trim().length} of at least ${MIN_BIO} characters.`}
            error={errors.bio}
            required
          >
            <Textarea
              rows={6}
              maxLength={MAX_BIO}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-h4 text-ink font-semibold">Qualifications</h2>
            <p className="text-body-s text-ink-2">
              Your highest and most relevant, up to {MAX_QUALIFICATIONS}. You&apos;ll upload the
              certificates in a later step.
            </p>
          </div>
          <ol className="flex flex-col gap-5" aria-label="Qualifications">
            {rows.map((r, i) => (
              <li key={r.key} className="border-line flex flex-col gap-3 rounded-md border p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-body-s text-ink font-semibold">Qualification {i + 1}</span>
                  {rows.length > 1 ? (
                    <IconButton
                      label={`Remove qualification ${i + 1}`}
                      size="sm"
                      icon={<Trash2 aria-hidden="true" />}
                      onClick={() => setRows((current) => current.filter((x) => x.key !== r.key))}
                    />
                  ) : null}
                </div>
                <Field
                  label="Qualification"
                  hint="e.g. BEd (Science), Diploma in Education"
                  error={errors[`qualifications[${i}].title`]}
                  required
                >
                  <Input
                    value={r.title}
                    maxLength={150}
                    onChange={(e) => updateRow(r.key, { title: e.target.value })}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                  <Field
                    label="Where you studied"
                    error={errors[`qualifications[${i}].institution`]}
                    required
                  >
                    <Input
                      value={r.institution}
                      maxLength={150}
                      onChange={(e) => updateRow(r.key, { institution: e.target.value })}
                    />
                  </Field>
                  <Field
                    label="Year completed"
                    error={errors[`qualifications[${i}].yearCompleted`]}
                    required
                  >
                    <Input
                      inputMode="numeric"
                      maxLength={4}
                      value={r.yearCompleted}
                      onChange={(e) => updateRow(r.key, { yearCompleted: e.target.value })}
                    />
                  </Field>
                </div>
              </li>
            ))}
          </ol>
          {rows.length < MAX_QUALIFICATIONS ? (
            <div>
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<Plus aria-hidden="true" />}
                onClick={addRow}
              >
                Add another qualification
              </Button>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          Save and continue
        </Button>
        <NextLink
          href="/teach"
          className="text-crimson inline-flex min-h-11 items-center px-3 font-semibold hover:underline"
        >
          Back to your application
        </NextLink>
      </div>
    </form>
  );
}
