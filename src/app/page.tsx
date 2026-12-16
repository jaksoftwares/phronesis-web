import type { Metadata } from 'next';
import { Home } from '@/features/website/home';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { siteOrigin } from '@/lib/config';

export function generateMetadata(): Metadata {
  return {
    title: { absolute: 'Phronesis Homeschool: online learning for Grades 7 to 12 in Kenya' },
    description:
      'An online homeschool for Kenyan learners in Grades 7 to 12. Christ-centred education that joins academic excellence with practical wisdom and character.',
    alternates: { canonical: `${siteOrigin()}/` },
  };
}

export default async function HomePage() {
  const facts = await siteFacts();
  return (
    <SiteShell>
      <Home facts={facts} />
    </SiteShell>
  );
}
