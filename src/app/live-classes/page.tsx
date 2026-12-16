import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveClasses } from '@/features/website/live-classes';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { siteOrigin } from '@/lib/config';

export function generateMetadata(): Metadata {
  return {
    title: 'Live classes',
    description:
      'One-to-one and group classes with checked teachers, live online for Kenyan learners. How booking, joining and cancelling work.',
    alternates: { canonical: `${siteOrigin()}/live-classes` },
  };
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
