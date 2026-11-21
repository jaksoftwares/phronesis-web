import { LegalPage, legalMetadata, requestedVersion } from '@/features/legal/legal-page';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  return legalMetadata('terms', requestedVersion((await searchParams).version));
}

export default async function TermsPage({ searchParams }: Props) {
  return <LegalPage slug="terms" version={requestedVersion((await searchParams).version)} />;
}
