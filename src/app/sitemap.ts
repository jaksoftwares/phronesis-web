import type { MetadataRoute } from 'next';
import { siteFacts, siteLinks } from '@/features/website/site-facts';
import { siteOrigin } from '@/lib/config';
import { storeSitemap } from '@/lib/server-api';

// Read at request time: a product listed or withdrawn shows here at once.
export const dynamic = 'force-dynamic';

/** Public pages for search engines: the home page, every page in the site menu, and listed exam papers. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const facts = await siteFacts();
  const products = facts.released.has('exam-store') ? ((await storeSitemap()) ?? []) : [];
  return [
    { url: `${origin}/`, changeFrequency: 'weekly', priority: 1 },
    ...siteLinks(facts).menu.map(({ href }) => ({
      url: `${origin}${href}`,
      changeFrequency: href === '/exams' ? ('daily' as const) : ('monthly' as const),
      priority: href === '/exams' ? 0.8 : 0.5,
    })),
    ...products.map((p) => ({
      url: `${origin}/exams/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
  ];
}
