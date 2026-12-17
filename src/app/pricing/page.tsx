import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Pricing } from '@/features/website/pricing';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { offeredPlans } from '@/lib/server-api';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Plans and prices',
    description:
      'What Phronesis Homeschool plans cost in Kenyan shillings, what each one includes, and how to pay by M-PESA.',
    path: '/pricing',
  });
}

export default async function Page() {
  const facts = await siteFacts();
  if (!facts.released.has('plans')) notFound();
  return (
    <SiteShell>
      <Pricing facts={facts} plans={await offeredPlans()} />
    </SiteShell>
  );
}
