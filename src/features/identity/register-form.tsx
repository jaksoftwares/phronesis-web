'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioGroup } from '@/components/ui/choice';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { applyServerErrors } from '@/lib/api/forms';
import { useApi } from '@/lib/api/provider';
import { newPassword, PASSWORD_HINT } from './password-fields';
import { ResendVerification } from './resend-verification';

const schema = z.object({
  accountType: z.enum(['Learner', 'Guardian', 'Teacher', 'Buyer'], {
    error: 'Choose who the account is for.',
  }),
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter your name.')
    .max(100, 'Keep your name to 100 characters.'),
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.'),
  password: newPassword,
  agree: z.literal(true, { error: 'Accept the terms of use and privacy notice to continue.' }),
});

type RegisterValues = z.input<typeof schema>;

export interface PublishedVersion {
  version: number;
  title: string;
}

export function RegisterForm({
  terms,
  privacy,
  teachersOpen = false,
  buyersOpen = false,
  initialAccountType,
}: {
  terms: PublishedVersion;
  privacy: PublishedVersion;
  /** Teacher applications are released: offer the teacher account type. */
  teachersOpen?: boolean;
  /** The exam papers store is open: offer an account just for buying papers. */
  buyersOpen?: boolean;
  initialAccountType?: RegisterValues['accountType'];
}) {
  const api = useApi();
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      accountType: initialAccountType,
      displayName: '',
      email: '',
      password: '',
      agree: false as unknown as true,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/auth/register', {
        body: {
          accountType: values.accountType!,
          displayName: values.displayName,
          email: values.email,
          password: values.password,
          termsVersion: terms.version,
          privacyVersion: privacy.version,
        },
      });
      setRegisteredEmail(data?.email ?? values.email);
    } catch (error) {
      // "agreements" means the documents changed while the form was open: the page must be reloaded.
      setFormError(
        applyServerErrors(error, setError, ['accountType', 'displayName', 'email', 'password'])
      );
    }
  });

  if (registeredEmail) {
    return (
      <div className="flex flex-col gap-5">
        <Alert tone="success" title="Check your email">
          We sent a confirmation link to <strong className="text-ink">{registeredEmail}</strong>.
          Open it to finish creating your account. The link expires in 24 hours.
        </Alert>
        <div className="flex items-start gap-3">
          <MailCheck className="text-ink-3 mt-1 size-5 shrink-0" aria-hidden="true" />
          <p className="text-body-s text-ink-2">
            Nothing yet? Check your spam folder, or ask for a new link.
          </p>
        </div>
        <ResendVerification email={registeredEmail} />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert tone="danger" title="We couldn't create your account">
          {formError}
        </Alert>
      ) : null}

      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-body-s text-ink font-semibold">
          Who is this account for?
          <span className="text-crimson" aria-hidden="true">
            {' '}
            *
          </span>
        </legend>
        <Controller
          control={control}
          name="accountType"
          render={({ field }) => (
            <RadioGroup
              aria-label="Who is this account for?"
              aria-required
              aria-invalid={errors.accountType ? true : undefined}
              value={field.value}
              onValueChange={field.onChange}
              options={[
                {
                  value: 'Learner',
                  label: "I'm a learner",
                  description: 'Study, practise and join classes.',
                },
                {
                  value: 'Guardian',
                  label: "I'm a parent or guardian",
                  description: "Follow and support a learner's progress.",
                },
                ...(teachersOpen
                  ? [
                      {
                        value: 'Teacher',
                        label: "I'm a teacher",
                        description:
                          'Apply to teach. We check every application before anyone teaches.',
                      },
                    ]
                  : []),
                ...(buyersOpen
                  ? [
                      {
                        value: 'Buyer',
                        label: "I'm here to buy exam papers",
                        description: 'Buy past papers and marking schemes from the store.',
                      },
                    ]
                  : []),
              ]}
            />
          )}
        />
        {errors.accountType ? (
          <p className="text-body-s text-danger font-semibold" role="alert">
            {errors.accountType.message}
          </p>
        ) : null}
      </fieldset>

      <Field label="Your name" error={errors.displayName?.message} required>
        <Input autoComplete="name" {...register('displayName')} />
      </Field>
      <Field label="Email address" error={errors.email?.message} required>
        <Input type="email" autoComplete="email" inputMode="email" {...register('email')} />
      </Field>
      <Field label="Password" hint={PASSWORD_HINT} error={errors.password?.message} required>
        <Input type="password" autoComplete="new-password" {...register('password')} />
      </Field>

      <div className="flex flex-col gap-1">
        <Controller
          control={control}
          name="agree"
          render={({ field }) => (
            <Checkbox
              checked={field.value === true}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              aria-invalid={errors.agree ? true : undefined}
              label={
                <>
                  I have read and accept the{' '}
                  <TextLink href="/legal/terms" external>
                    {terms.title}
                  </TextLink>{' '}
                  and the{' '}
                  <TextLink href="/legal/privacy" external>
                    {privacy.title}
                  </TextLink>
                  .
                </>
              }
            />
          )}
        />
        {errors.agree ? (
          <p className="text-body-s text-danger font-semibold" role="alert">
            {errors.agree.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" fullWidth loading={isSubmitting}>
        Create account
      </Button>
      <p className="text-body-s text-ink-2 text-center">
        Already have an account? <TextLink href="/login">Sign in</TextLink>
      </p>
    </form>
  );
}
