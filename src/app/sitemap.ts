import type { MetadataRoute } from 'next';
import { policyLinks, siteFacts, siteLinks } from '@/features/website/site-facts';
import { subjectHref } from '@/features/website/subjects';
import { siteOrigin } from '@/lib/config';
import { referenceData, storeSitemap, subjectHasTopics } from '@/lib/server-api';

// Read at request time: a product listed or withdrawn shows here at once.
export const dynamic = 'force-dynamic';

/** Every subject with a topic list; pages without one ask not to be listed. */
async function subjectPages(): Promise<string[]> {
  const grades = (await referenceData())?.grades ?? [];
  const pages = await Promise.all(
    grades.flatMap((g) =>
      g.subjects.map(async (s) =>
        (await subjectHasTopics(Number(g.number), s.code)) ? subjectHref(g.number, s.code) : null
      )
    )
  );
  return pages.filter((href) => href !== null);
}

/** Public pages for search engines: the home page, every page in the site menu, subjects, exam papers and policies. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const facts = await siteFacts();
  const [products, subjects] = await Promise.all([
    facts.released.has('exam-store') ? storeSitemap() : null,
    facts.released.has('subjects') ? subjectPages() : [],
  ]);
  return [
    { url: `${origin}/`, changeFrequency: 'weekly', priority: 1 },
    ...siteLinks(facts).menu.map(({ href }) => ({
      url: `${origin}${href}`,
      changeFrequency: href === '/exams' ? ('daily' as const) : ('monthly' as const),
      priority: href === '/exams' ? 0.8 : 0.5,
    })),
    ...subjects.map((href) => ({
      url: `${origin}${href}`,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
    ...policyLinks(facts).map(({ href }) => ({
      url: `${origin}${href}`,
      changeFrequency: 'yearly' as const,
      priority: 0.2,
    })),
    ...(products ?? []).map((p) => ({
      url: `${origin}/exams/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
  ];
}
