'use client';

import { History } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/display';
import { Pagination } from '@/components/ui/navigation';
import { ErrorState } from '@/components/ui/states';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { usePermission } from '@/lib/session/session-provider';
import { actionName } from './audit';
import { Changes } from './audit-parts';

type Kind = 'teacher' | 'resource' | 'payment';

const KINDS: Record<Kind, { permission: string; about: string }> = {
  teacher: {
    permission: 'audit.teachers',
    about: 'Their application, documents, agreement and standing, newest first.',
  },
  resource: {
    permission: 'audit.content',
    about: 'Edits, reviews, rights and publishing, newest first.',
  },
  payment: {
    permission: 'audit.payments',
    about: 'The payment and the order it is for, with refunds, newest first.',
  },
};

/** Opens what was done about one record. Shows only to people who may see that kind of history. */
export function HistoryButton({
  kind,
  id,
  name,
  size = 'md',
}: {
  kind: Kind;
  id: string;
  name: string;
  size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const may = usePermission(KINDS[kind].permission);
  if (!may) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        variant="neutral"
        size={size}
        leadingIcon={<History aria-hidden="true" />}
        aria-label={`History of ${name}`}
        onClick={() => setOpen(true)}
      >
        History
      </Button>
      <DialogContent size="lg" title={`History of ${name}`} description={KINDS[kind].about}>
        <Entries kind={kind} id={id} />
      </DialogContent>
    </Dialog>
  );
}

function useHistory(kind: Kind, id: string, page: number) {
  const api = useApi();
  const query = { page, size: 10 };
  const teacher = api.query.useQuery(
    'get',
    '/api/v1/admin/teachers/{userId}/audit',
    { params: { path: { userId: id }, query } },
    { enabled: kind === 'teacher' }
  );
  const resource = api.query.useQuery(
    'get',
    '/api/v1/admin/resources/{id}/audit',
    { params: { path: { id }, query } },
    { enabled: kind === 'resource' }
  );
  const payment = api.query.useQuery(
    'get',
    '/api/v1/admin/payments/{id}/audit',
    { params: { path: { id }, query } },
    { enabled: kind === 'payment' }
  );
  return { teacher, resource, payment }[kind];
}

function Entries({ kind, id }: { kind: Kind; id: string }) {
  const [page, setPage] = useState(1);
  const history = useHistory(kind, id, page);

  if (history.isPending) return <Skeleton className="h-48 w-full" />;
  if (history.isError)
    return <ErrorState error={history.error} onRetry={() => void history.refetch()} />;
  const { data: entries, meta } = history.data;
  if (entries.length === 0)
    return <p className="text-body text-ink-2">Nothing has been recorded yet.</p>;
  const totalPages = Number(meta.pagination?.totalPages ?? 1);
  return (
    <>
      <ol className="divide-line flex flex-col divide-y">
        {entries.map((e) => (
          <li key={e.id} className="py-3">
            <p className="text-body text-ink font-semibold">{actionName(e.action)}</p>
            <p className="text-body-s text-ink-2">
              {formatDateTime(e.occurredAt)},{' '}
              {e.actorId
                ? `by ${e.actorName ?? 'someone whose name is no longer held'}`
                : 'automatic'}
            </p>
            {e.changes.length > 0 ? (
              <details className="mt-1">
                <summary className="text-body-s text-crimson w-fit cursor-pointer font-semibold">
                  What was recorded
                </summary>
                <Changes changes={e.changes} />
              </details>
            ) : null}
          </li>
        ))}
      </ol>
      {totalPages > 1 ? (
        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={Number(meta.pagination?.totalItems)}
          onPageChange={setPage}
          itemLabel="entries"
          className="mt-4"
        />
      ) : null}
    </>
  );
}
