import type { Metadata } from 'next';
import NextLink from 'next/link';
import { notFound } from 'next/navigation';
import { AuthShell } from '@/components/layout/auth-shell';
import { buttonVariants } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { isFeatureEnabled } from '@/lib/server-api';

export const metadata: Metadata = {
  title: 'Apply to teach',
  description:
    'Teach Kenyan Junior and Senior School learners with Phronesis Homeschool. Every teacher is checked before they teach.',
};

const STEPS = [
  {
    title: 'Create a teacher account',
    body: 'With your own email address. Confirm it from the email we send you.',
  },
  {
    title: 'Fill in your application',
    body: 'Your details, qualifications and experience, and the grades and subjects you teach.',
  },
  {
    title: 'Upload your documents',
    body: 'Your national ID, certificates and, if you have one, your TSC registration.',
  },
  {
    title: 'Review and interview',
    body: 'An academic reviewer checks your application and may invite you to a short online interview.',
  },
];

/** Public entry for teachers. Exists only once teacher applications and sign-up are released. */
export default async function ApplyToTeachPage() {
  const [teachers, registration] = await Promise.all([
    isFeatureEnabled('teacher-applications'),
    isFeatureEnabled('registration'),
  ]);
  if (!teachers || !registration) notFound();

  return (
    <AuthShell
      title="Teach with Phronesis"
      description="Teach Junior and Senior School learners across Kenya, live online. We check every teacher before they teach, to keep learners safe."
    >
      <ol className="flex flex-col gap-4" aria-label="How to apply">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-3">
            <span
              className="bg-crimson-soft text-crimson-deep text-caption flex size-7 shrink-0 items-center justify-center rounded-full font-bold"
              aria-hidden="true"
            >
              {i + 1}
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-body text-ink font-semibold">{step.title}</span>
              <span className="text-body-s text-ink-2">{step.body}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-body-s text-ink-2">
        Once approved, you accept the teacher agreement and complete onboarding before your first
        class.
      </p>
      <NextLink href="/register?as=teacher" className={buttonVariants({ fullWidth: true })}>
        Create a teacher account
      </NextLink>
      <p className="text-body-s text-ink-2 text-center">
        Already applied? <TextLink href="/login">Sign in</TextLink>
      </p>
    </AuthShell>
  );
}
