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
import { Spinner } from '@/components/ui/spinner';
import { isApiError, userMessage } from '@/lib/api/errors';
import { applyServerErrors } from '@/lib/api/forms';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { newPassword, PASSWORD_HINT, withConfirmation } from '@/features/identity/password-fields';

const schema = withConfirmation({ password: newPassword });

type Values = { password: string; confirm: string };

const LINK_INVALID = 'staff.invitation_link_invalid';

/**
 * Opened from a staff invitation email. Shows who it's for, then the person chooses their password.
 * Loading the page only reads the invitation; nothing is used up until they submit.
 */
export function AcceptInvitation() {
  const api = useApi();
  const token = useSearchParams().get('token') ?? '';
  const preview = api.query.useQuery(
    'post',
    '/api/v1/auth/invitation',
    { body: { token } },
    { enabled: token.length > 0, retry: false }
  );
  const [accepted, setAccepted] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(false);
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
      const { data } = await api.fetch.POST('/api/v1/auth/invitation/accept', {
        body: { token, password },
      });
      setAccepted(data?.email ?? preview.data?.email ?? '');
    } catch (error) {
      if (isApiError(error) && error.code === LINK_INVALID) {
        setLinkInvalid(true);
        return;
      }
      setFormError(applyServerErrors(error, setError, ['password']));
    }
  });

  if (accepted !== null) {
    return (
      <div className="flex flex-col gap-5" role="status" aria-live="polite">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="text-success mt-0.5 size-6 shrink-0" aria-hidden="true" />
          <p className="text-body text-ink">
            Welcome to the team. Your account is ready. Sign in with{' '}
            <strong className="break-all">{accepted}</strong> and your new password. You&apos;ll
            then set up two-step verification with an authenticator app on your phone.
          </p>
        </div>
        <Button asChild fullWidth>
          <NextLink href="/login">Sign in</NextLink>
        </Button>
      </div>
    );
  }

  const invalid =
    !token ||
    linkInvalid ||
    (preview.isError && isApiError(preview.error) && preview.error.code === LINK_INVALID);
  if (invalid) {
    return (
      <Alert tone="warning" title="This invitation can't be used">
        It has expired, been withdrawn or already been used. Ask the person who invited you to send
        it again.
      </Alert>
    );
  }

  if (preview.isPending) {
    return (
      <div className="flex items-center gap-3 py-4" role="status" aria-live="polite">
        <Spinner />
        <span className="text-body text-ink-2">Opening your invitation…</span>
      </div>
    );
  }

  if (preview.isError) {
    return (
      <Alert tone="danger" title="We couldn't open your invitation">
        {userMessage(preview.error)}
      </Alert>
    );
  }

  const invitation = preview.data;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <p className="text-body text-ink-2">
        Hello {invitation.displayName}. You&apos;re joining Phronesis Homeschool as{' '}
        <strong className="text-ink">{invitation.roles.join(', ')}</strong>. Choose a password for{' '}
        <strong className="text-ink break-all">{invitation.email}</strong>.
      </p>
      {formError ? (
        <Alert tone="danger" title="Your account wasn't created">
          {formError}
        </Alert>
      ) : null}
      {/* Lets password managers save the new password against this address. */}
      <input type="email" autoComplete="username" value={invitation.email} readOnly hidden />
      <Field label="Password" hint={PASSWORD_HINT} error={errors.password?.message} required>
        <Input type="password" autoComplete="new-password" {...register('password')} />
      </Field>
      <Field label="Type it again" error={errors.confirm?.message} required>
        <Input type="password" autoComplete="new-password" {...register('confirm')} />
      </Field>
      <Button type="submit" fullWidth loading={isSubmitting}>
        Accept and create my account
      </Button>
      <p className="text-body-s text-ink-3">
        This invitation works until {formatDateTime(invitation.expiresAt)}.
      </p>
    </form>
  );
}
