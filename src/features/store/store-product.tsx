import NextLink from 'next/link';
import { Badge } from '@/components/ui/display';
import type { LegalKind } from '@/features/legal/documents';
import { PolicyNote } from '@/features/legal/policy-note';
import { JsonLd } from '@/features/website/json-ld';
import { breadcrumbData } from '@/features/website/structured-data';
import { formatDate, formatKes } from '@/lib/format';
import { listingFacts } from './store-catalogue';
import { AddToCart } from './add-to-cart';
import { PaperPreview } from './paper-preview';
import {
  EXAM_KINDS,
  PRODUCT_KINDS,
  productStructuredData,
  type StorePaper,
  type StoreProductPage,
} from './store';

function minutes(total: number): string {
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} minutes`;
  const h = hours === 1 ? '1 hour' : `${hours} hours`;
  return rest === 0 ? h : `${h} ${rest} minutes`;
}

/** "Mock · Term 2 2024 · Paper 1 · 2 hours 30 minutes · 100 marks" */
export function paperFacts(p: StorePaper): string {
  const e = p.exam;
  return [
    e ? EXAM_KINDS[e.kind] : null,
    e
      ? e.term != null
        ? `Term ${Number(e.term)} ${Number(e.year)}`
        : String(Number(e.year))
      : null,
    e?.paperNumber != null ? `Paper ${Number(e.paperNumber)}` : null,
    e ? minutes(Number(e.durationMinutes)) : null,
    e ? `${Number(e.totalMarks)} marks` : null,
    e?.source ?? null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function PaperRow({
  slug,
  paper: p,
  previewPages,
}: {
  slug: string;
  paper: StorePaper;
  previewPages: number;
}) {
  const pages = Number(p.pages);
  return (
    <li className="border-line flex flex-col gap-3 border-b py-5 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="text-body-l text-ink font-semibold">{p.title}</h3>
        <p className="text-body-s text-ink-2 mt-1">{paperFacts(p)}</p>
        <p className="text-body-s text-ink-3 mt-1">
          {pages === 1 ? '1 page' : `${pages} pages`}
          {p.hasMarkingScheme ? ' · Has a marking scheme' : ''}
          <span className="sr-only"> · Reference </span>
          <span aria-hidden="true"> · </span>
          <span className="font-mono">{p.reference}</span>
        </p>
      </div>
      <PaperPreview
        slug={slug}
        paperId={p.id}
        title={p.title}
        pages={Math.min(previewPages, pages)}
      />
    </li>
  );
}

/** A product on sale: what it contains, its price and a free preview of each paper. */
export function StoreProduct({
  page,
  url,
  published,
}: {
  page: StoreProductPage;
  url: string;
  /** Legal documents that have been published. */
  published: ReadonlySet<LegalKind>;
}) {
  const p = page.product;
  const facts = listingFacts(p);
  return (
    <>
      <JsonLd data={productStructuredData(page, url)} />
      <JsonLd
        data={breadcrumbData(new URL(url).origin, [
          { name: 'Exam papers', path: '/exams' },
          { name: p.title, path: `/exams/${p.slug}` },
        ])}
      />
      <nav aria-label="Breadcrumb" className="text-body-s mb-6">
        <ol className="text-ink-3 flex flex-wrap gap-2">
          <li>
            <NextLink href="/exams" className="text-crimson font-semibold hover:underline">
              Exam papers
            </NextLink>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink-2">
            {p.title}
          </li>
        </ol>
      </nav>
      <article className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5">
            <Badge>{PRODUCT_KINDS[p.kind]}</Badge>
            {p.isNew ? <Badge tone="info">New</Badge> : null}
            {p.saleOn ? <Badge tone="brand">On sale</Badge> : null}
          </div>
          <h1 className="font-heading text-h1 text-ink sm:text-display-l mt-3 font-semibold">
            {p.title}
          </h1>
          {facts ? <p className="text-body-l text-ink-2 mt-3">{facts}</p> : null}
          {page.description ? (
            <p className="text-body text-ink-2 mt-5 max-w-2xl whitespace-pre-line">
              {page.description}
            </p>
          ) : null}
          <section aria-labelledby="papers" className="mt-10">
            <h2 id="papers" className="font-heading text-h2 text-ink font-semibold">
              {page.papers.length === 1 ? 'The paper' : `${page.papers.length} papers`}
            </h2>
            <ul className="border-line bg-paper mt-4 rounded-lg border px-5">
              {page.papers.map((paper) => (
                <PaperRow
                  key={paper.id}
                  slug={p.slug}
                  paper={paper}
                  previewPages={Number(page.previewPages)}
                />
              ))}
            </ul>
          </section>
        </div>
        <aside className="lg:pt-10">
          <div className="border-line bg-paper sticky top-28 rounded-lg border p-5">
            <p className="text-body-s text-ink-3">Price</p>
            <p className="font-heading text-h1 text-ink mt-1 font-semibold">
              {formatKes(p.priceNow)}
            </p>
            {p.saleOn ? (
              <p className="text-body-s text-ink-2 mt-1">
                <s>
                  <span className="sr-only">Was </span>
                  {formatKes(p.price)}
                </s>
                {p.saleEndsAt ? ` · Sale ends ${formatDate(p.saleEndsAt)}` : ''}
              </p>
            ) : null}
            <div className="mt-5">
              <AddToCart productId={p.id} slug={p.slug} title={p.title} />
            </div>
            <p className="text-body-s text-ink-2 mt-4">
              Each paper is a PDF with your name and order number on every page. View it online any
              time, and download it a set number of times.
            </p>
            {page.papers.some((x) => x.hasMarkingScheme) ? (
              <p className="text-body-s text-ink-2 mt-2">
                {page.markingSchemesIncluded
                  ? 'Marking schemes are included: ask for them from your papers once bought.'
                  : page.markingSchemePrice != null
                    ? `Marking schemes on request, ${formatKes(page.markingSchemePrice)} each.`
                    : 'Marking schemes on request, once you have the paper.'}
              </p>
            ) : null}
            <div className="mt-4">
              <PolicyNote
                kinds={['ExamLicence', 'Refunds']}
                published={published}
                before="Before you buy"
              />
            </div>
          </div>
        </aside>
      </article>
    </>
  );
}
