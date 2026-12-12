import NextLink from 'next/link';
import type { ReactNode } from 'react';
import { PublicShell } from '@/components/layout/public-shell';
import { buttonVariants } from '@/components/ui/button';
import type { NavItem } from '@/lib/navigation';

const NAV: readonly NavItem[] = [{ label: 'Exam papers', href: '/exams' }];

const FOOTER: readonly NavItem[] = [
  { label: 'Exam papers', href: '/exams' },
  { label: 'Terms of use', href: '/legal/terms' },
  { label: 'Privacy policy', href: '/legal/privacy' },
];

/** The public frame around the exam papers store. */
export function StoreShell({ children }: { children: ReactNode }) {
  return (
    <PublicShell
      nav={NAV}
      footerLinks={FOOTER}
      headerActions={
        <NextLink href="/login" className={buttonVariants({ variant: 'neutral', size: 'sm' })}>
          Sign in
        </NextLink>
      }
    >
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 sm:py-12">{children}</div>
    </PublicShell>
  );
}
