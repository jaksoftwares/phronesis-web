import { notFound } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { SkipLink } from '@/components/layout/public-shell';
import { formatDate } from '@/lib/format';
import { currentLegalDocument, type LegalSlug } from '@/lib/server-api';
import { LegalText } from './legal-text';

/** A published legal document. Until Phronesis publishes one, its address is a plain 404. */
export async function LegalPage({ slug }: { slug: LegalSlug }) {
  const document = await currentLegalDocument(slug);
  if (!document) notFound();

  return (
    <div className="bg-parchment flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-line bg-paper border-b">
        <div className="mx-auto flex h-20 max-w-[1200px] items-center px-4 sm:px-6">
          <Logo size="sm" />
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex-1 px-4 py-10 focus:outline-none sm:px-6 sm:py-14"
      >
        <article className="border-line bg-paper mx-auto max-w-3xl rounded-lg border p-6 sm:p-10">
          <p className="eyebrow">Version {document.version}</p>
          <h1 className="font-heading text-h1 text-ink sm:text-display-l mt-2 font-semibold">
            {document.title}
          </h1>
          <p className="text-body-s text-ink-3 mt-2">
            Published {formatDate(document.publishedAt)}
          </p>
          <div className="gold-rule mt-6" aria-hidden="true" />
          <LegalText markdown={document.body} />
        </article>
      </main>
      <footer className="border-line bg-paper border-t">
        <p className="text-caption text-ink-3 mx-auto max-w-[1200px] px-4 py-5 sm:px-6">
          Phronesis Homeschool, Kenya
        </p>
      </footer>
    </div>
  );
}

export async function legalMetadata(slug: LegalSlug) {
  const document = await currentLegalDocument(slug);
  return document
    ? { title: document.title }
    : { title: 'Page not found', robots: { index: false } };
}
