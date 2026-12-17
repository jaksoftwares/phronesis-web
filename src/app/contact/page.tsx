import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Contact } from '@/features/website/contact';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Contact us',
    description: 'How to reach Phronesis Homeschool.',
    path: '/contact',
  });
}

/** Exists once there is a way to reach us: an email or phone set in the console, or the help desk. */
export default async function ContactPage() {
  const facts = await siteFacts();
  if (facts.contact !== null && !facts.canContact) notFound();
  return (
    <SiteShell>
      <Contact facts={facts} />
    </SiteShell>
  );
}
