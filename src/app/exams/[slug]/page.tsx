import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { StoreProduct } from '@/features/store/store-product';
import { StoreShell } from '@/features/store/store-shell';
import { pageMetadata } from '@/features/website/page-metadata';
import { siteFacts } from '@/features/website/site-facts';
import { siteOrigin } from '@/lib/config';
import { storeProduct } from '@/lib/server-api';

type Props = { params: Promise<{ slug: string }> };

// One API call per request, shared by the metadata and the page.
const load = cache((slug: string) => storeProduct(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) return { title: 'Page not found', robots: { index: false } };
  const description =
    page.description?.slice(0, 160) ??
    `${page.product.title}: exam papers with marking schemes. Preview before you buy.`;
  return pageMetadata({
    title: page.product.title,
    description,
    path: `/exams/${page.product.slug}`,
  });
}

export default async function ExamProductPage({ params }: Props) {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) notFound();
  return (
    <StoreShell>
      <StoreProduct
        page={page}
        url={`${siteOrigin()}/exams/${page.product.slug}`}
        published={(await siteFacts()).published}
      />
    </StoreShell>
  );
}
