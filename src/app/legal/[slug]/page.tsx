import { notFound } from 'next/navigation';
import { legalKindAt } from '@/features/legal/documents';
import { LegalPage, legalMetadata, requestedVersion } from '@/features/legal/legal-page';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props) {
  const kind = legalKindAt((await params).slug);
  if (!kind) return { title: 'Page not found', robots: { index: false } };
  return legalMetadata(kind, requestedVersion((await searchParams).version));
}

export default async function LegalDocumentPage({ params, searchParams }: Props) {
  const kind = legalKindAt((await params).slug);
  if (!kind) notFound();
  return <LegalPage kind={kind} version={requestedVersion((await searchParams).version)} />;
}
