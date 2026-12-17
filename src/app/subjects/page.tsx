import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Subjects } from '@/features/website/subjects';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { referenceData } from '@/lib/server-api';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Subjects',
    description:
      'The subjects Kenyan learners study in each grade, with the topics of each one in order.',
    path: '/subjects',
  });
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
