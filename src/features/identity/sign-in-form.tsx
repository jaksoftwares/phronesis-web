'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { applyServerErrors } from '@/lib/api/forms';
import { landingFor, safeNext } from '@/lib/navigation';
import { useRestoredSession, useSessionActions } from '@/lib/session/session-provider';

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

type SignInValues = z.infer<typeof schema>;

/**
 * One sign-in for everyone; where people land depends on their roles. The API decides every refusal
 * (wrong password, locked, unverified, suspended) and its message is shown as given.
 */
export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const state = useRestoredSession();
  const { signIn } = useSessionActions();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  // Already signed in (e.g. opened /login in a new tab): go straight on.
  useEffect(() => {
    if (state.status === 'authenticated') router.replace(next ?? landingFor(state.session));
  }, [state, next, router]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const session = await signIn(values.email, values.password);
      router.replace(next ?? landingFor(session));
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['email', 'password']));
    }
  });

  if (state.status !== 'anonymous') {
    return (
      <div className="flex justify-center py-6" role="status" aria-live="polite">
        <Spinner />
        <span className="sr-only">Checking whether you are signed in</span>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert tone="danger" title="We couldn't sign you in">
          {formError}
        </Alert>
      ) : null}
      <Field label="Email address" error={errors.email?.message} required>
        <Input
          type="email"
          autoComplete="username"
          inputMode="email"
          autoFocus
          {...register('email')}
        />
      </Field>
      <Field label="Password" error={errors.password?.message} required>
        <Input type="password" autoComplete="current-password" {...register('password')} />
      </Field>
      <Button type="submit" fullWidth loading={isSubmitting}>
        Sign in
      </Button>
    </form>
  );
}
