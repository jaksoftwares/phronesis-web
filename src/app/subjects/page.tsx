import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Subjects } from '@/features/website/subjects';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { siteOrigin } from '@/lib/config';
import { referenceData } from '@/lib/server-api';

export function generateMetadata(): Metadata {
  return {
    title: 'Subjects',
    description:
      'The subjects Kenyan learners study in each grade, with the topics of each one in order.',
    alternates: { canonical: `${siteOrigin()}/subjects` },
  };
}

export default async function Page() {
  const facts = await siteFacts();
  if (!facts.released.has('subjects')) notFound();
  return (
    <SiteShell>
      <Subjects reference={await referenceData()} />
    </SiteShell>
  );
}
