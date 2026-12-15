'use client';

import { useQueryClient } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

type Notification = components['schemas']['NotificationView'];
type Topic = components['schemas']['NotificationTopic'];
type EmailMode = components['schemas']['EmailMode'];

const INBOX = '/api/v1/me/notifications';
const UNREAD = '/api/v1/me/notifications/unread-count';
const PREFERENCES = '/api/v1/me/notification-preferences';

export const TOPICS: Record<Topic, { label: string; about: string }> = {
  Account: { label: 'Account', about: 'Sign-in, security and changes to your account' },
  Family: { label: 'Family', about: 'Links between guardians and learners' },
  Classes: {
    label: 'Classes',
    about: 'Bookings, changes, joining links, reminders and class questions',
  },
  Payments: { label: 'Payments', about: 'Payments, receipts, refunds and subscriptions' },
  Store: { label: 'Exam papers', about: 'Exam papers and marking schemes you bought or asked for' },
  Teaching: {
    label: 'Teaching',
    about: 'Your teacher application, standing, earnings and payouts',
  },
  Content: { label: 'Resources', about: 'Reviews of resources you wrote or co-author' },
  Support: { label: 'Help desk', about: 'Replies and updates on your help requests' },
  Announcements: { label: 'Announcements', about: 'News and notices from Phronesis' },
  Safeguarding: {
    label: 'Safeguarding',
    about: 'Concerns raised from classes, for safeguarding staff',
  },
};

const EMAIL_MODES: Record<EmailMode, string> = {
  Immediately: 'Email me at once',
  DailyDigest: 'One email a day',
  Off: 'No email',
};

/** Account → Notifications: everything sent to the person, newest first; opening one marks it read. */
export function NotificationCentre() {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', INBOX, {
    params: { query: { unread: unreadOnly || undefined, page } },
  });
  const [busy, setBusy] = useState(false);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['get', INBOX] }),
      queryClient.invalidateQueries({ queryKey: ['get', UNREAD] }),
    ]);
  }

  async function open(n: Notification) {
    if (!n.readAt) {
      try {
        await api.fetch.POST(`${INBOX}/{id}/read`, { params: { path: { id: n.id } } });
        await refresh();
      } catch (e) {
        // Still take them to what the notice is about.
        toast.error(userMessage(e));
      }
    }
    if (n.path) router.push(n.path);
  }

  async function readAll() {
    setBusy(true);
    try {
      await api.fetch.POST(`${INBOX}/read-all`);
      await refresh();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const pagination = list.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Everything Phronesis has told you, newest first. Choose which ones also come by email in notification settings."
        actions={
          <>
            <Button asChild variant="neutral">
              <NextLink href="/account/notifications/settings">Notification settings</NextLink>
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void readAll()}>
              Mark all read
            </Button>
          </>
        }
      />
      <div className="mb-6 max-w-xs">
        <Field label="Show">
          <Select
            value={unreadOnly ? 'unread' : 'all'}
            onValueChange={(v) => {
              setUnreadOnly(v === 'unread');
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All notifications' },
              { value: 'unread', label: 'Unread only' },
            ]}
          />
        </Field>
      </div>
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-3xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title={unreadOnly ? 'You have read everything' : 'No notifications yet'} />
      ) : (
        <div className="flex max-w-3xl flex-col gap-4">
          <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
            {list.data.data.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => void open(n)}
                  className={cn(
                    'hover:bg-parchment-2 flex w-full flex-col gap-1 px-5 py-4 text-left',
                    !n.readAt && 'bg-crimson-soft/40'
                  )}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    {!n.readAt ? (
                      <span className="bg-crimson size-2 rounded-full" aria-hidden="true" />
                    ) : null}
                    <span className="text-body text-ink font-semibold">{n.title}</span>
                    <Badge tone="neutral">{TOPICS[n.topic].label}</Badge>
                    {!n.readAt ? <span className="sr-only">(unread)</span> : null}
                  </span>
                  <span className="text-body-s text-ink-2">{n.message}</span>
                  <span className="text-caption text-ink-3">{formatDateTime(n.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="notifications"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** Account → Notifications → Settings: how each topic reaches the person by email. */
export function NotificationSettings() {
  const api = useApi();
  const queryClient = useQueryClient();
  const current = api.query.useQuery('get', PREFERENCES);
  const [choices, setChoices] = useState<Partial<Record<Topic, EmailMode>>>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    const topics = (Object.entries(choices) as [Topic, EmailMode][]).map(([topic, email]) => ({
      topic,
      email,
    }));
    if (topics.length === 0) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(PREFERENCES, { body: { topics } });
      queryClient.setQueryData(api.query.queryOptions('get', PREFERENCES).queryKey, data);
      setChoices({});
      toast.success('Notification settings saved.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Notification settings"
        description="Everything appears under the bell. Choose which topics also come by email, at once or gathered into one email a day."
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: 'Notifications', href: '/account/notifications' },
              { label: 'Settings' },
            ]}
          />
        }
      />
      {current.isPending ? (
        <Skeleton className="h-96 w-full max-w-3xl" />
      ) : current.isError ? (
        <ErrorState error={current.error} onRetry={() => void current.refetch()} />
      ) : (
        <Card className="max-w-3xl">
          <CardHeader title="Email" />
          <CardBody className="flex flex-col gap-5">
            <Alert tone="info">
              Account, payment and safeguarding notices always come by email at once, so you never
              miss something about your security or money.
            </Alert>
            <ul className="divide-line flex flex-col divide-y">
              {current.data.topics.map((t) => (
                <li
                  key={t.topic}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex flex-col">
                    <span className="text-body text-ink font-semibold">
                      {TOPICS[t.topic].label}
                    </span>
                    <span className="text-body-s text-ink-2">{TOPICS[t.topic].about}</span>
                  </div>
                  <div className="w-56">
                    <Select
                      aria-label={`Email for ${TOPICS[t.topic].label}`}
                      disabled={t.locked}
                      value={choices[t.topic] ?? t.email}
                      onValueChange={(v) =>
                        setChoices((c) => ({ ...c, [t.topic]: v as EmailMode }))
                      }
                      options={(Object.keys(EMAIL_MODES) as EmailMode[]).map((m) => ({
                        value: m,
                        label: EMAIL_MODES[m],
                      }))}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <div>
              <Button
                disabled={busy || Object.keys(choices).length === 0}
                onClick={() => void save()}
              >
                Save settings
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
    </>
  );
}
