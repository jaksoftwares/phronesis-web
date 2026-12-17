import NextLink from 'next/link';
import { notFound } from 'next/navigation';
import { pageMetadata } from '@/features/website/page-metadata';
import { SiteShell } from '@/features/website/site-shell';
import { formatDate } from '@/lib/format';
import { currentLegalDocument, legalDocumentVersion, type LegalDocument } from '@/lib/server-api';
import { LEGAL_DOCUMENTS, legalHref, type LegalKind } from './documents';
import { LegalText } from './legal-text';

/** `?version=2` asks for that exact version; anything else means the current one. */
export function requestedVersion(value: string | string[] | undefined): number | null {
  return typeof value === 'string' && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : null;
}

async function load(kind: LegalKind, version: number | null) {
  const { slug } = LEGAL_DOCUMENTS[kind];
  const current = await currentLegalDocument(slug);
  if (!current || version === null || version === Number(current.version)) {
    return { document: current, current };
  }
  return { document: await legalDocumentVersion(slug, version), current };
}

/** A published legal document. Until Phronesis publishes one, its address is a plain 404. */
export async function LegalPage({ kind, version }: { kind: LegalKind; version: number | null }) {
  const { document, current } = await load(kind, version);
  if (!document || !current) notFound();
  const outdated = Number(document.version) !== Number(current.version);

  return (
    <SiteShell>
      <div className="px-4 py-10 sm:px-6 sm:py-14">
        <article className="border-line bg-paper mx-auto max-w-3xl rounded-lg border p-6 sm:p-10">
          <p className="eyebrow">Version {document.version}</p>
          <h1 className="font-heading text-h1 text-ink sm:text-display-l mt-2 font-semibold">
            {document.title}
          </h1>
          <p className="text-body-s text-ink-3 mt-2">
            Published {formatDate(document.publishedAt)}
          </p>
          {outdated ? <EarlierVersionNote kind={kind} current={current} /> : null}
          <div className="gold-rule mt-6" aria-hidden="true" />
          <LegalText markdown={document.body} />
        </article>
      </div>
    </SiteShell>
  );
}

function EarlierVersionNote({ kind, current }: { kind: LegalKind; current: LegalDocument }) {
  return (
    <p className="border-line bg-parchment text-body-s text-ink-2 mt-5 rounded-md border px-4 py-3">
      This is an earlier version, kept so you can see what it said at the time. It has been replaced
      by version {current.version}.{' '}
      <NextLink href={legalHref(kind)} className="text-crimson font-semibold hover:underline">
        Read the current version
      </NextLink>
    </p>
  );
}

export async function legalMetadata(kind: LegalKind, version: number | null) {
  const { document, current } = await load(kind, version);
  if (!document || !current) return { title: 'Page not found', robots: { index: false } };
  // Earlier versions stay readable but are not offered to search engines.
  return Number(document.version) === Number(current.version)
    ? pageMetadata({
        title: document.title,
        description: `${document.title} of Phronesis Homeschool, version ${document.version}, published ${formatDate(document.publishedAt)}.`,
        path: legalHref(kind),
      })
    : { title: `${document.title} (version ${document.version})`, robots: { index: false } };
}
