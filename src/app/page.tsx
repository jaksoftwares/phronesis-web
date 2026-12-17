import type { Metadata } from 'next';
import { Home } from '@/features/website/home';
import { JsonLd } from '@/features/website/json-ld';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { organisationData } from '@/features/website/structured-data';
import { siteOrigin } from '@/lib/config';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Phronesis Homeschool: online learning for Grades 7 to 12 in Kenya',
    description:
      'An online homeschool for Kenyan learners in Grades 7 to 12. Christ-centred education that joins academic excellence with practical wisdom and character.',
    path: '/',
    standalone: true,
  });
}

export default async function HomePage() {
  const facts = await siteFacts();
  return (
    <SiteShell>
      <JsonLd data={organisationData(siteOrigin(), facts.contact)} />
      <Home facts={facts} />
    </SiteShell>
  );
}
