import type { Metadata } from 'next';
import NextLink from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Apply to teach',
    description:
      'Teach Kenyan Junior and Senior School learners with Phronesis Homeschool. Every teacher is checked before they teach.',
    path: '/apply-to-teach',
  });
}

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
  if (!(await siteFacts()).teachersCanApply) notFound();

  return (
    <SiteShell>
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col gap-5">
          <h1 className="font-heading text-display-l text-ink sm:text-display-xl font-semibold text-balance">
            Teach with Phronesis
          </h1>
          <p className="text-body-l text-ink-2 max-w-xl">
            Teach Junior and Senior School learners across Kenya, live online. We check every
            teacher before they teach, to keep learners safe.
          </p>
        </div>
        <div className="border-line bg-paper flex flex-col gap-6 self-start rounded-lg border p-6 sm:p-8">
          <h2 className="font-heading text-h1 text-ink font-semibold">How to apply</h2>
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
            Once approved, you accept the teacher agreement and complete onboarding before your
            first class.
          </p>
          <NextLink href="/register?as=teacher" className={buttonVariants({ fullWidth: true })}>
            Create a teacher account
          </NextLink>
          <p className="text-body-s text-ink-2 text-center">
            Already applied? <TextLink href="/login">Sign in</TextLink>
          </p>
        </div>
      </div>
    </SiteShell>
  );
}
