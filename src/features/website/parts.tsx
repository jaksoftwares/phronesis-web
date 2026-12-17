import NextLink from 'next/link';
import type { ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';

/** The width and spacing of a public page. */
export const PAGE = 'mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16';

/** The opening of a public page: its title and one short paragraph. */
export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-heading text-display-l text-ink sm:text-display-xl font-semibold text-balance">
        {title}
      </h1>
      {children ? <p className="text-body-l text-ink-2 max-w-2xl">{children}</p> : null}
    </div>
  );
}

/** A band of the page: its heading on the left, its content on the right. */
export function Band({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="border-line grid gap-6 border-t py-10 sm:py-14 md:grid-cols-[2fr_3fr] md:gap-10"
    >
      <h2 id={id} className="font-heading text-h1 text-ink scroll-mt-24 font-semibold">
        {title}
      </h2>
      <div className="flex flex-col items-start gap-6">{children}</div>
    </section>
  );
}

/** Things to do in order. */
export function Steps({ label, steps }: { label: string; steps: readonly string[] }) {
  return (
    <ol aria-label={label} className="flex flex-col gap-4">
      {steps.map((step, i) => (
        <li key={step} className="flex gap-4">
          <span
            aria-hidden="true"
            className="font-heading text-h2 text-crimson w-6 shrink-0 font-semibold"
          >
            {i + 1}
          </span>
          <span className="text-body-l text-ink-2">{step}</span>
        </li>
      ))}
    </ol>
  );
}

/** Create an account (while sign-up is open), or sign in to go on. */
export function GetStarted({
  signUpOpen,
  signIn,
}: {
  signUpOpen: boolean;
  signIn: { label: string; href: string };
}) {
  return (
    <div className="flex flex-wrap gap-3">
      {signUpOpen ? (
        <NextLink href="/register" className={buttonVariants({})}>
          Create an account
        </NextLink>
      ) : null}
      <NextLink
        href={signIn.href}
        className={buttonVariants({ variant: signUpOpen ? 'neutral' : 'primary' })}
      >
        {signIn.label}
      </NextLink>
    </div>
  );
}
