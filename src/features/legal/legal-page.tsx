import NextLink from 'next/link';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { SkipLink } from '@/components/layout/public-shell';
import { formatDate } from '@/lib/format';
import {
  currentLegalDocument,
  legalDocumentVersion,
  type LegalDocument,
  type LegalSlug,
} from '@/lib/server-api';
import { LegalText } from './legal-text';

/** `?version=2` asks for that exact version; anything else means the current one. */
export function requestedVersion(value: string | string[] | undefined): number | null {
  return typeof value === 'string' && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : null;
}

async function load(slug: LegalSlug, version: number | null) {
  const current = await currentLegalDocument(slug);
  if (!current || version === null || version === Number(current.version)) {
    return { document: current, current };
  }
  return { document: await legalDocumentVersion(slug, version), current };
}

/** A published legal document. Until Phronesis publishes one, its address is a plain 404. */
export async function LegalPage({ slug, version }: { slug: LegalSlug; version: number | null }) {
  const { document, current } = await load(slug, version);
  if (!document || !current) notFound();
  const outdated = Number(document.version) !== Number(current.version);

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
          {outdated ? <EarlierVersionNote slug={slug} current={current} /> : null}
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

function EarlierVersionNote({ slug, current }: { slug: LegalSlug; current: LegalDocument }) {
  return (
    <p className="border-line bg-parchment text-body-s text-ink-2 mt-5 rounded-md border px-4 py-3">
      This is an earlier version, kept so you can see what was agreed at the time. It has been
      replaced by version {current.version}.{' '}
      <NextLink href={`/legal/${slug}`} className="text-crimson font-semibold hover:underline">
        Read the current version
      </NextLink>
    </p>
  );
}

export async function legalMetadata(slug: LegalSlug, version: number | null) {
  const { document, current } = await load(slug, version);
  if (!document || !current) return { title: 'Page not found', robots: { index: false } };
  // Earlier versions stay readable but are not offered to search engines.
  return Number(document.version) === Number(current.version)
    ? { title: document.title }
    : { title: `${document.title} (version ${document.version})`, robots: { index: false } };
}
