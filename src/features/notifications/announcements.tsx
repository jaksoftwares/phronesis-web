'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge, Card, CardBody, Skeleton } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { isApiError } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';

const MINE = '/api/v1/me/announcements';
const INBOX = '/api/v1/me/notifications';

/** Announcements sent to the person that are still showing, newest first. */
export function MyAnnouncements() {
  const api = useApi();
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', MINE, { params: { query: { page } } });
  const pagination = list.data?.meta.pagination;

  return (
    <>
      <PageHeader title="Announcements" description="News and notices from Phronesis for you." />
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-3xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title="No announcements right now" />
      ) : (
        <div className="flex max-w-3xl flex-col gap-4">
          <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
            {list.data.data.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 px-5 py-4">
                <span className="flex flex-wrap items-center gap-2">
                  <TextLink href={`/announcements/${a.id}`} className="text-body font-semibold">
                    {a.title}
                  </TextLink>
                  {a.readAt ? null : <Badge tone="brand">New</Badge>}
                </span>
                <span className="text-caption text-ink-3">{formatDateTime(a.publishedAt)}</span>
              </li>
            ))}
          </ul>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="announcements"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** One announcement. Opening it marks it, and its notification, read. */
export function MyAnnouncement({ id }: { id: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const announcement = useQuery({
    queryKey: ['announcement', id],
    queryFn: async () => {
      const { data } = await api.fetch.POST(`${MINE}/{id}/read`, { params: { path: { id } } });
      void queryClient.invalidateQueries({ queryKey: ['get', MINE] });
      void queryClient.invalidateQueries({ queryKey: ['get', INBOX] });
      void queryClient.invalidateQueries({ queryKey: ['get', `${INBOX}/unread-count`] });
      return data!;
    },
  });

  if (announcement.isPending) return <Skeleton className="h-64 w-full max-w-3xl" />;
  // Withdrawn or past its date: notices sent earlier still link here.
  if (announcement.isError && isApiError(announcement.error) && announcement.error.status === 404)
    return (
      <EmptyState
        title="This announcement is no longer showing"
        action={<TextLink href="/announcements">See current announcements</TextLink>}
      >
        It has been taken down or its date has passed.
      </EmptyState>
    );
  if (announcement.isError)
    return <ErrorState error={announcement.error} onRetry={() => void announcement.refetch()} />;

  const a = announcement.data;
  return (
    <>
      <PageHeader
        title={a.title}
        description={formatDateTime(a.publishedAt)}
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: 'Announcements', href: '/announcements' }, { label: a.title }]}
          />
        }
      />
      <Card className="max-w-3xl">
        <CardBody>
          <p className="text-body text-ink break-words whitespace-pre-line">{a.body}</p>
        </CardBody>
      </Card>
    </>
  );
}
