import { LegalPage, legalMetadata, requestedVersion } from '@/features/legal/legal-page';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  return legalMetadata('privacy', requestedVersion((await searchParams).version));
}

export default async function PrivacyPage({ searchParams }: Props) {
  return <LegalPage slug="privacy" version={requestedVersion((await searchParams).version)} />;
}
