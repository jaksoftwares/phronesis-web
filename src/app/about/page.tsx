import type { Metadata } from 'next';
import { About } from '@/features/website/about';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { siteOrigin } from '@/lib/config';

export function generateMetadata(): Metadata {
  return {
    title: 'About',
    description:
      'What Phronesis Homeschool stands for: accessible, high-quality, Christ-centred education for Kenyan learners in Junior and Senior School.',
    alternates: { canonical: `${siteOrigin()}/about` },
  };
}

export default async function AboutPage() {
  const facts = await siteFacts();
  return (
    <SiteShell>
      <About facts={facts} />
    </SiteShell>
  );
}
