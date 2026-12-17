import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/config';

// Read at request time: the address differs between staging and production.
export const dynamic = 'force-dynamic';

/**
 * Everything may be read: pages that don't belong in search results say so themselves (a "noindex" tag,
 * which a search engine can only see on a page it may read), and staging is closed by its web server.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
