import type { Metadata } from 'next';
import { Faq } from '@/features/website/faq';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Questions and answers',
    description: 'Answers about using Phronesis Homeschool, from accounts to getting help.',
    path: '/faq',
  });
}

export default async function Page() {
  const facts = await siteFacts();
  return (
    <SiteShell>
      <Faq facts={facts} />
    </SiteShell>
  );
}
