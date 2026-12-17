'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.'),
});

/**
 * Asks for a reset link. The confirmation is worded so it never says whether the address has an
 * account (the API gives the same answer either way).
 */
export function ForgotPasswordForm() {
  const api = useApi();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await api.fetch.POST('/api/v1/auth/password/forgot', { body: { email } });
      setSentTo(email);
    } catch (error) {
      setFormError(userMessage(error));
    }
  });

  if (sentTo) {
    return (
      <div className="flex flex-col gap-5">
        <Alert tone="success" title="Check your email">
          If <strong className="text-ink">{sentTo}</strong> has a Phronesis account, we have sent it
          a link to choose a new password. The link expires in one hour.
        </Alert>
        <p className="text-body-s text-ink-2">
          Nothing arrived? Check your spam folder, or{' '}
          <button
            type="button"
            className="text-crimson font-semibold hover:underline"
            onClick={() => setSentTo(null)}
          >
            try again
          </button>{' '}
          in a minute.
        </p>
        <TextLink href="/login">Back to sign in</TextLink>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert tone="danger" title="We couldn't send the link">
          {formError}
        </Alert>
      ) : null}
      <Field label="Email address" error={errors.email?.message} required>
        <Input
          type="email"
          autoComplete="email"
          inputMode="email"
          autoFocus
          {...register('email')}
        />
      </Field>
      <Button type="submit" fullWidth loading={isSubmitting}>
        Send reset link
      </Button>
      <p className="text-body-s text-ink-2 text-center">
        Remembered it? <TextLink href="/login">Sign in</TextLink>
      </p>
    </form>
  );
}
