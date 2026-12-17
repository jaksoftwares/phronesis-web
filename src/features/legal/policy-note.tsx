import { Fragment } from 'react';
import { TextLink } from '@/components/ui/link';
import { LEGAL_DOCUMENTS, legalHref, type LegalKind } from './documents';

/** "Before you pay, read our refund policy and exam paper licence." Names only what is published. */
export function PolicyNote({
  kinds,
  published,
  before,
}: {
  kinds: readonly LegalKind[];
  published: ReadonlySet<LegalKind>;
  before: string;
}) {
  const open = kinds.filter((kind) => published.has(kind));
  if (open.length === 0) return null;
  return (
    <p className="text-body-s text-ink-2">
      {before}, read our{' '}
      {open.map((kind, i) => (
        <Fragment key={kind}>
          {i > 0 ? ' and ' : ''}
          <TextLink href={legalHref(kind)} external>
            {LEGAL_DOCUMENTS[kind].label.toLowerCase()}
          </TextLink>
        </Fragment>
      ))}
      .
    </p>
  );
}
