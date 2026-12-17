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
import { TextLink } from '@/components/ui/link';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { isApiError } from '@/lib/api/errors';
import { applyServerErrors } from '@/lib/api/forms';
import { landingFor } from '@/lib/landing';
import { safeNext } from '@/lib/navigation';
import { useRestoredSession, useSessionActions } from '@/lib/session/session-provider';
import type { MfaChallenge } from '@/lib/session/session-manager';
import { ResendVerification } from './resend-verification';
import { EnrolStep, VerifyStep } from './sign-in-second-step';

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
  // Set when the password was right but the address is not confirmed yet: offer a new link.
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const features = useEnabledFeatures();
  const registrationOpen = features.has('registration');
  const teachersOpen = registrationOpen && features.has('teacher-applications');
  // Set when the password was right and a second step (code, or staff set-up) is needed.
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);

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
    setUnverifiedEmail(null);
    try {
      const result = await signIn(values.email, values.password);
      if (result.kind === 'secondStep') {
        setChallenge(result.challenge);
        return;
      }
      router.replace(next ?? landingFor(result.session));
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['email', 'password']));
      if (isApiError(error) && error.code === 'auth.email_not_verified')
        setUnverifiedEmail(values.email);
    }
  });

  if (challenge && state.status === 'anonymous') {
    return challenge.purpose === 'Enrol' ? (
      <EnrolStep challenge={challenge} onRestart={() => setChallenge(null)} />
    ) : (
      <VerifyStep challenge={challenge} onRestart={() => setChallenge(null)} />
    );
  }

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
      {unverifiedEmail ? <ResendVerification email={unverifiedEmail} /> : null}
      <Field label="Email address" error={errors.email?.message} required>
        <Input
          type="email"
          autoComplete="username"
          inputMode="email"
          autoFocus
          {...register('email')}
        />
      </Field>
      <div className="flex flex-col gap-2">
        <Field label="Password" error={errors.password?.message} required>
          <Input type="password" autoComplete="current-password" {...register('password')} />
        </Field>
        <TextLink href="/forgot-password" className="text-body-s self-end">
          Forgot your password?
        </TextLink>
      </div>
      <Button type="submit" fullWidth loading={isSubmitting}>
        Sign in
      </Button>
      {registrationOpen ? (
        <p className="text-body-s text-ink-2 text-center">
          New to Phronesis? <TextLink href="/register">Create an account</TextLink>
        </p>
      ) : null}
      {teachersOpen ? (
        <p className="text-body-s text-ink-2 text-center">
          Want to teach with Phronesis? <TextLink href="/apply-to-teach">Apply to teach</TextLink>
        </p>
      ) : null}
    </form>
  );
}
