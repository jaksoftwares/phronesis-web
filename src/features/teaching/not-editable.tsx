import NextLink from 'next/link';
import { Alert } from '@/components/ui/display';

/** Shown on a step's page when the application is with the reviewers or decided. */
export function NotEditable() {
  return (
    <Alert tone="info" title="Your application can't be changed right now" className="max-w-2xl">
      It&apos;s with our reviewers, or a decision has been made. We&apos;ll let you know if anything
      needs changing.{' '}
      <NextLink href="/teach" className="text-crimson font-semibold underline">
        See where your application is
      </NextLink>
    </Alert>
  );
}
