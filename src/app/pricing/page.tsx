import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Pricing } from '@/features/website/pricing';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { siteOrigin } from '@/lib/config';
import { offeredPlans } from '@/lib/server-api';

export function generateMetadata(): Metadata {
  return {
    title: 'Plans and prices',
    description:
      'What Phronesis Homeschool plans cost in Kenyan shillings, what each one includes, and how to pay by M-PESA.',
    alternates: { canonical: `${siteOrigin()}/pricing` },
  };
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
