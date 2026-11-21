'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Alert, Card, CardBody, CardHeader } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyServerErrors } from '@/lib/api/forms';
import { useApi } from '@/lib/api/provider';
import { useSessionActions } from '@/lib/session/session-provider';

const MAX_NAME = 100;

const nameSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter your name.')
    .max(MAX_NAME, `Keep your name to ${MAX_NAME} characters.`),
});

/** The name on the account, with an inline form to change it. */
export function NameField({ name }: { name: string }) {
  const api = useApi();
  const { reload } = useSessionActions();
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<{ displayName: string }>({
    resolver: zodResolver(nameSchema),
    defaultValues: { displayName: name },
  });

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-body text-ink">{name}</span>
        <Button
          variant="tertiary"
          size="sm"
          aria-label="Change name"
          onClick={() => {
            reset({ displayName: name });
            setFormError(null);
            setEditing(true);
          }}
        >
          Change
        </Button>
      </div>
    );
  }

  const onSubmit = handleSubmit(async ({ displayName }) => {
    setFormError(null);
    try {
      await api.fetch.PATCH('/api/v1/me/profile', { body: { displayName } });
      await reload();
      setEditing(false);
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['displayName']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
      {formError ? (
        <Alert tone="danger" title="Your name wasn't changed">
          {formError}
        </Alert>
      ) : null}
      <Field
        label="Name"
        hint="As you'd like teachers and staff to see it."
        error={errors.displayName?.message}
        required
      >
        <Input autoComplete="name" autoFocus maxLength={MAX_NAME} {...register('displayName')} />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={isSubmitting}>
          Save name
        </Button>
        <Button variant="tertiary" onClick={() => setEditing(false)} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const emailSchema = z.object({
  newEmail: z
    .string()
    .trim()
    .min(1, 'Enter your new email address.')
    .email('Enter a valid email address.'),
  currentPassword: z.string().min(1, 'Enter your current password.'),
});

type EmailValues = z.infer<typeof emailSchema>;

/**
 * Change of email address. Nothing changes until the person uses the link sent to the new address,
 * so a typing mistake never locks them out.
 */
export function EmailCard({ email }: { email: string }) {
  const api = useApi();
  const [editing, setEditing] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { newEmail: '', currentPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/email', { body: values });
      setSentTo(data?.email ?? values.newEmail);
      setEditing(false);
      reset();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['newEmail', 'currentPassword']));
    }
  });

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title="Email address"
        description="Where we send sign-in links and account notices."
      />
      <CardBody className="flex flex-col gap-5">
        <p className="text-body text-ink break-all">{email}</p>
        {sentTo ? (
          <Alert tone="info" title="Check your inbox">
            We sent a link to <strong className="break-all">{sentTo}</strong>. Open it within 24
            hours to start using that address. Until then, your account keeps using {email}.
          </Alert>
        ) : null}
        {editing ? (
          <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
            {formError ? (
              <Alert tone="danger" title="Your email address wasn't changed">
                {formError}
              </Alert>
            ) : null}
            <Field label="New email address" error={errors.newEmail?.message} required>
              <Input type="email" autoComplete="email" autoFocus {...register('newEmail')} />
            </Field>
            <Field
              label="Current password"
              hint="To check it's really you."
              error={errors.currentPassword?.message}
              required
            >
              <Input
                type="password"
                autoComplete="current-password"
                {...register('currentPassword')}
              />
            </Field>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={isSubmitting}>
                Send confirmation link
              </Button>
              <Button variant="tertiary" onClick={() => setEditing(false)} disabled={isSubmitting}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setFormError(null);
                setEditing(true);
              }}
            >
              Change email address
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
