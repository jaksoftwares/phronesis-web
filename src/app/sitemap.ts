import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/config';
import { isFeatureEnabled, storeSitemap } from '@/lib/server-api';

// Read at request time: a product listed or withdrawn shows here at once.
export const dynamic = 'force-dynamic';

/** Public pages for search engines: the exam papers store and every listed product, once it is released. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!(await isFeatureEnabled('exam-store'))) return [];
  const origin = siteOrigin();
  const products = (await storeSitemap()) ?? [];
  return [
    { url: `${origin}/exams`, changeFrequency: 'daily', priority: 0.8 },
    ...products.map((p) => ({
      url: `${origin}/exams/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
  ];
}
