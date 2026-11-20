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
import { newPassword, PASSWORD_HINT, withConfirmation } from './password-fields';

const schema = withConfirmation(
  { currentPassword: z.string().min(1, 'Enter your current password.'), newPassword },
  'newPassword'
);

type Values = { currentPassword: string; newPassword: string; confirm: string };

/** Change password while signed in. This device stays signed in; every other device is signed out. */
export function ChangePasswordCard() {
  const api = useApi();
  const [changed, setChanged] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setChanged(false);
    try {
      await api.fetch.POST('/api/v1/me/password', {
        body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
      });
      reset();
      setChanged(true);
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['currentPassword', 'newPassword']));
    }
  });

  return (
    <Card className="max-w-2xl">
      <CardHeader title="Password" description="Changing it signs you out on every other device." />
      <CardBody>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {changed ? (
            <Alert tone="success" title="Password changed">
              Use your new password next time you sign in. Your other devices have been signed out.
            </Alert>
          ) : null}
          {formError ? (
            <Alert tone="danger" title="Your password wasn't changed">
              {formError}
            </Alert>
          ) : null}
          {/* Lets password managers pair the new password with this account. */}
          <Field label="Current password" error={errors.currentPassword?.message} required>
            <Input
              type="password"
              autoComplete="current-password"
              {...register('currentPassword')}
            />
          </Field>
          <Field
            label="New password"
            hint={PASSWORD_HINT}
            error={errors.newPassword?.message}
            required
          >
            <Input type="password" autoComplete="new-password" {...register('newPassword')} />
          </Field>
          <Field label="Type the new password again" error={errors.confirm?.message} required>
            <Input type="password" autoComplete="new-password" {...register('confirm')} />
          </Field>
          <div>
            <Button type="submit" loading={isSubmitting}>
              Change password
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
