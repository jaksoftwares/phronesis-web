import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { readStoreSearch, storeHref } from '@/features/store/store';
import { JsonLd } from '@/features/website/json-ld';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { SiteShell } from '@/features/website/site-shell';
import { breadcrumbData } from '@/features/website/structured-data';
import { SubjectPage, subjectHref } from '@/features/website/subjects';
import { siteOrigin } from '@/lib/config';
import { librarySamples, storeProducts, subjectOutline } from '@/lib/server-api';

type Props = { params: Promise<{ grade: string; code: string }> };

// One API call per request, shared by the metadata and the page. Null for anything that isn't an offered subject.
const load = cache(async (grade: string, code: string) => {
  if (!/^\d{1,2}$/.test(grade) || !/^[a-z][a-z0-9_]{1,59}$/.test(code)) return null;
  const outline = await subjectOutline(Number(grade), code);
  return outline?.isOffered ? outline : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { grade, code } = await params;
  const outline = await load(grade, code);
  if (!outline) return { title: 'Page not found', robots: { index: false } };
  const name = `${outline.subjectName}, ${outline.gradeName}`;
  return {
    ...pageMetadata({
      title: name,
      description: `The topics Kenyan learners cover in ${name}, in order.`,
      path: subjectHref(outline.grade, outline.subjectCode),
    }),
    // Without a topic list there is little for a search engine to show.
    ...(!outline.strands.some((s) => !s.isArchived)
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

export default async function Page({ params }: Props) {
  const { grade, code } = await params;
  const [facts, outline] = await Promise.all([siteFacts(), load(grade, code)]);
  if (!outline || !facts.released.has('subjects')) notFound();
  const query = { grade: String(Number(grade)), subject: code };
  const [resources, papers] = await Promise.all([
    facts.released.has('library') ? librarySamples(query) : null,
    facts.released.has('exam-store') ? storeProducts({ ...query, size: '1' }) : null,
  ]);
  return (
    <SiteShell>
      <JsonLd
        data={breadcrumbData(siteOrigin(), [
          { name: 'Subjects', path: '/subjects' },
          {
            name: `${outline.subjectName}, ${outline.gradeName}`,
            path: subjectHref(outline.grade, outline.subjectCode),
          },
        ])}
      />
      <SubjectPage
        outline={outline}
        resources={resources?.items ?? []}
        examPapersHref={papers?.data.length ? storeHref(readStoreSearch(query)) : null}
        facts={facts}
      />
    </SiteShell>
  );
}
