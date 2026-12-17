import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveClasses } from '@/features/website/live-classes';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Live classes',
    description:
      'One-to-one and group classes with checked teachers, live online for Kenyan learners. How booking, joining and cancelling work.',
    path: '/live-classes',
  });
}

export default async function Page() {
  const facts = await siteFacts();
  if (!facts.released.has('classes')) notFound();
  return (
    <SiteShell>
      <LiveClasses facts={facts} />
    </SiteShell>
  );
}
