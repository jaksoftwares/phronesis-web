'use client';

import NextLink from 'next/link';
import { can } from '@/lib/session/permissions';
import { useSession } from '@/lib/session/session-provider';
import { recordName, recordPage, valueText, words, type AuditEntry } from './audit';

const link = 'text-crimson font-semibold hover:underline';

/** The record an entry is about: its name today and its kind, opening its page where the viewer may see it. */
export function AboutRecord({ entry }: { entry: AuditEntry }) {
  const { session } = useSession();
  if (!entry.targetType) return <span className="text-ink-3">No one record</span>;
  const href = recordPage(entry.targetType, entry.targetId, (p) => can(session, p));
  const kind = recordName(entry.targetType);
  const name = entry.targetName ?? kind;
  return (
    <span className="flex flex-col items-start">
      {href ? (
        <NextLink href={href} className={link}>
          {name}
        </NextLink>
      ) : (
        <span>{name}</span>
      )}
      {entry.targetName ? <span className="text-body-s text-ink-3">{kind}</span> : null}
    </span>
  );
}

export function Actor({ entry }: { entry: AuditEntry }) {
  const { session } = useSession();
  if (!entry.actorId) return <span className="text-ink-3">Phronesis, by itself</span>;
  if (!entry.actorName) return <span className="text-ink-3">Name no longer held</span>;
  return can(session, 'users.view') ? (
    <NextLink href={`/staff/users/${entry.actorId}`} className={link}>
      {entry.actorName}
    </NextLink>
  ) : (
    <>{entry.actorName}</>
  );
}

/** What was recorded, side by side. */
export function Changes({ changes }: { changes: AuditEntry['changes'] }) {
  if (changes.length === 0)
    return <p className="text-body-s text-ink-3">No further details were recorded.</p>;
  return (
    <dl className="divide-line flex flex-col divide-y">
      {changes.map((c) => (
        <div key={c.field} className="grid gap-x-4 gap-y-1 py-2 sm:grid-cols-[11rem_1fr]">
          <dt className="text-body-s text-ink-3 font-semibold">{words(c.field)}</dt>
          <dd className="text-body text-ink min-w-0 break-words whitespace-pre-line">
            {c.before !== null ? (
              <>
                <span className="text-body-s text-ink-3">Before: </span>
                {valueText(c.before)}
                <br />
                <span className="text-body-s text-ink-3">After: </span>
              </>
            ) : null}
            {valueText(c.after)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
