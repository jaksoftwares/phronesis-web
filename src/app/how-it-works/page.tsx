import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HowItWorks } from '@/features/website/how-it-works';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'How it works',
    description:
      'How learners, parents and guardians, and teachers use Phronesis Homeschool, step by step.',
    path: '/how-it-works',
  });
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
