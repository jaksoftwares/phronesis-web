import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HowItWorks } from '@/features/website/how-it-works';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { siteOrigin } from '@/lib/config';

export function generateMetadata(): Metadata {
  return {
    title: 'How it works',
    description:
      'How learners, parents and guardians, and teachers use Phronesis Homeschool, step by step.',
    alternates: { canonical: `${siteOrigin()}/how-it-works` },
  };
}

export default async function Page() {
  const facts = await siteFacts();
  if (!facts.howItWorksOpen) notFound();
  return (
    <SiteShell>
      <HowItWorks facts={facts} />
    </SiteShell>
  );
}
