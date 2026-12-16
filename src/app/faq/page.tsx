import type { Metadata } from 'next';
import { Faq } from '@/features/website/faq';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { siteOrigin } from '@/lib/config';

export function generateMetadata(): Metadata {
  return {
    title: 'Questions and answers',
    description: 'Answers about using Phronesis Homeschool, from accounts to getting help.',
    alternates: { canonical: `${siteOrigin()}/faq` },
  };
}

export default async function Page() {
  const facts = await siteFacts();
  return (
    <SiteShell>
      <Faq facts={facts} />
    </SiteShell>
  );
}
