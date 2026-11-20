'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2 } from 'lucide-react';
import NextLink from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { isApiError } from '@/lib/api/errors';
import { applyServerErrors } from '@/lib/api/forms';
import { useApi } from '@/lib/api/provider';
import { newPassword, PASSWORD_HINT, withConfirmation } from './password-fields';

const schema = withConfirmation({ password: newPassword });

type Values = { password: string; confirm: string };

/** Opened from the emailed reset link. The token is sent with the new password, never on page load. */
export function ResetPasswordForm() {
  const api = useApi();
  const token = useSearchParams().get('token');
  const [done, setDone] = useState(false);
  const [linkInvalid, setLinkInvalid] = useState(!token);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    try {
      await api.fetch.POST('/api/v1/auth/password/reset', {
        body: { token: token ?? '', password },
      });
      setDone(true);
    } catch (error) {
      if (isApiError(error) && error.code === 'identity.verification_link_invalid') {
        setLinkInvalid(true);
        return;
      }
      setFormError(applyServerErrors(error, setError, ['password']));
    }
  });

  if (done) {
    return (
      <div className="flex flex-col gap-5" role="status" aria-live="polite">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="text-success mt-0.5 size-6 shrink-0" aria-hidden="true" />
          <p className="text-body text-ink">
            Your password has been changed and you have been signed out on every device. Sign in
            with your new password.
          </p>
        </div>
        <Button asChild fullWidth>
          <NextLink href="/login">Sign in</NextLink>
        </Button>
      </div>
    );
  }

  if (linkInvalid) {
    return (
      <div className="flex flex-col gap-5">
        <Alert tone="warning" title="This link can't be used">
          Reset links work once and expire after an hour. Ask for a new one and use it straight
          away.
        </Alert>
        <Button asChild variant="secondary" fullWidth>
          <NextLink href="/forgot-password">Ask for a new link</NextLink>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert tone="danger" title="Your password wasn't changed">
          {formError}
        </Alert>
      ) : null}
      <Field label="New password" hint={PASSWORD_HINT} error={errors.password?.message} required>
        <Input type="password" autoComplete="new-password" autoFocus {...register('password')} />
      </Field>
      <Field label="Type it again" error={errors.confirm?.message} required>
        <Input type="password" autoComplete="new-password" {...register('confirm')} />
      </Field>
      <Button type="submit" fullWidth loading={isSubmitting}>
        Set new password
      </Button>
      <p className="text-body-s text-ink-2 text-center">
        <TextLink href="/login">Back to sign in</TextLink>
      </p>
    </form>
  );
}
