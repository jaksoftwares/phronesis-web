'use client';

import { useQueryClient } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { TOPICS } from '@/features/notifications/notifications';
import { serverErrors } from '@/features/people/details-forms';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { LastChanged } from './last-changed';

type Notice = components['schemas']['NoticeTemplateView'];
type NoticeText = components['schemas']['NoticeText'];
type Topic = components['schemas']['NotificationTopic'];

const NOTICES = '/api/v1/admin/notification-templates';
const ALL = 'all';

const columns: readonly Column<Notice>[] = [
  {
    key: 'name',
    header: 'Notice',
    cell: (n) => (
      <div className="flex flex-col items-start">
        <NextLink
          href={`/staff/notices/${encodeURIComponent(n.code)}`}
          className="text-crimson font-semibold hover:underline"
        >
          {n.name}
        </NextLink>
        <span className="text-body-s text-ink-3">{n.words.title}</span>
      </div>
    ),
  },
  { key: 'to', header: 'Sent to', cell: (n) => n.recipient },
  { key: 'topic', header: 'Topic', cell: (n) => TOPICS[n.topic].label },
  {
    key: 'wording',
    header: 'Wording',
    cell: (n) =>
      n.isBuiltIn ? (
        <span className="text-ink-3">As supplied</span>
      ) : (
        <Badge tone="gold">Changed</Badge>
      ),
  },
];

/** Staff Console → Notice wording: every notice Phronesis sends, and what it says. */
export function NoticeWording() {
  const api = useApi();
  const [topic, setTopic] = useState(ALL);
  const [search, setSearch] = useState('');
  const notices = api.query.useQuery('get', NOTICES);
  const term = search.trim().toLowerCase();
  const rows = notices.data?.filter(
    (n) =>
      (topic === ALL || n.topic === topic) &&
      [n.name, n.recipient, n.words.title, n.words.message].some((t) =>
        t.toLowerCase().includes(term)
      )
  );
  const topics = [...new Set(notices.data?.map((n) => n.topic))];

  return (
    <>
      <PageHeader
        title="Notice wording"
        description="What the notices in people’s inboxes and emails say. When each one is sent, and to whom, can’t be changed here."
      />
      <div className="mb-6 flex flex-wrap items-end gap-4">
        <Field label="Topic" className="w-full sm:w-60">
          <Select
            value={topic}
            onValueChange={setTopic}
            options={[
              { value: ALL, label: 'All topics' },
              ...topics.map((t: Topic) => ({ value: t, label: TOPICS[t].label })),
            ]}
          />
        </Field>
        <Field label="Find a notice" className="w-full sm:w-72">
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
      </div>
      <DataTable
        caption="Notices"
        columns={columns}
        rows={rows}
        rowKey={(n) => n.code}
        loading={notices.isPending}
        error={notices.isError ? notices.error : undefined}
        onRetry={() => void notices.refetch()}
        empty={<EmptyState title="No notice matches">Try another word or topic.</EmptyState>}
      />
    </>
  );
}

export function NoticeEditor({ code }: { code: string }) {
  const api = useApi();
  const notices = api.query.useQuery('get', NOTICES);
  const notice = notices.data?.find((n) => n.code === code);
  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: 'Notice wording', href: '/staff/notices' },
          { label: notice?.name ?? 'Notice' },
        ]}
      />
      {notices.isPending ? (
        <Skeleton className="h-96 w-full max-w-3xl" />
      ) : notices.isError ? (
        <ErrorState error={notices.error} onRetry={() => void notices.refetch()} />
      ) : notice ? (
        <Editor key={notice.changedAt} notice={notice} />
      ) : (
        <EmptyState title="There is no such notice">
          Go back to the list and choose one from there.
        </EmptyState>
      )}
    </>
  );
}

function Editor({ notice }: { notice: Notice }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(notice.words.title);
  const [message, setMessage] = useState(notice.words.message);
  const [email, setEmail] = useState(notice.words.email ?? '');
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sample, setSample] = useState<NoticeText | null>(null);
  const [busy, setBusy] = useState<'save' | 'preview' | null>(null);
  const [resetting, setResetting] = useState(false);
  const params = { path: { code: notice.code } };
  const words = { title, message, email: email.trim() || null };

  /** The preview is of the words as they were then, so a change takes it away. */
  function edit(change: () => void) {
    change();
    setSample(null);
  }

  function store(next: Notice | undefined) {
    if (!next) return;
    queryClient.setQueryData(
      api.query.queryOptions('get', NOTICES).queryKey,
      (all: Notice[] | undefined) => all?.map((n) => (n.code === next.code ? next : n))
    );
  }

  async function run(kind: 'save' | 'preview', work: () => Promise<void>) {
    setBusy(kind);
    setErrors({});
    setFailure(null);
    try {
      await work();
    } catch (e) {
      const { fields, message: other } = serverErrors(e);
      setErrors(fields);
      setFailure(other);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title={notice.name} description={`Sent to: ${notice.recipient}`} />
      <div className="flex max-w-3xl flex-col gap-6">
        <Card>
          <CardHeader title="What it says" />
          <CardBody>
            <form
              noValidate
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                void run('save', async () => {
                  const { data } = await api.fetch.PUT(`${NOTICES}/{code}`, {
                    params,
                    body: words,
                  });
                  toast.success('Wording saved. It is used from the next notice.');
                  store(data);
                });
              }}
            >
              {failure ? <Alert tone="danger">{failure}</Alert> : null}
              <Field label="Title" hint="Also the email’s subject." error={errors.title} required>
                <Input
                  maxLength={150}
                  value={title}
                  onChange={(e) => edit(() => setTitle(e.target.value))}
                />
              </Field>
              <Field
                label="Message"
                hint="Shown in the person’s inbox. Up to 600 characters."
                error={errors.message}
                required
              >
                <Textarea
                  rows={4}
                  maxLength={600}
                  value={message}
                  onChange={(e) => edit(() => setMessage(e.target.value))}
                />
              </Field>
              <Field
                label="Opening of the email"
                optionalText="optional"
                hint="If the email should start differently from the message."
                error={errors.email}
              >
                <Textarea
                  rows={4}
                  maxLength={600}
                  value={email}
                  onChange={(e) => edit(() => setEmail(e.target.value))}
                />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={busy === 'save'}>
                  Save wording
                </Button>
                <Button
                  variant="secondary"
                  loading={busy === 'preview'}
                  onClick={() =>
                    void run('preview', async () => {
                      const { data } = await api.fetch.POST(`${NOTICES}/{code}/preview`, {
                        params,
                        body: words,
                      });
                      setSample(data ?? null);
                    })
                  }
                >
                  Preview
                </Button>
                {notice.isBuiltIn ? null : (
                  <Button variant="tertiary" onClick={() => setResetting(true)}>
                    Go back to the supplied wording
                  </Button>
                )}
              </div>
              <LastChanged at={notice.changedAt} by={notice.changedBy} />
            </form>
          </CardBody>
        </Card>

        {sample ? (
          <Card role="status">
            <CardHeader title="Preview" description="With made-up details. Nothing was sent." />
            <CardBody className="flex flex-col gap-3">
              <p className="text-body text-ink font-semibold">{sample.title}</p>
              <p className="text-body text-ink whitespace-pre-line">{sample.message}</p>
              {sample.email !== sample.message ? (
                <div>
                  <p className="text-body-s text-ink-3">The email opens with:</p>
                  <p className="text-body text-ink whitespace-pre-line">{sample.email}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>
        ) : null}

        <Card>
          <CardHeader
            title="What can be filled in"
            description={
              notice.placeholders.length > 0
                ? 'Write these exactly as shown, with the curly brackets. Each is replaced when the notice is sent.'
                : 'This notice reads the same for everyone, so it has nothing to fill in.'
            }
          />
          {notice.placeholders.length > 0 ? (
            <CardBody>
              <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[11rem_1fr]">
                {notice.placeholders.map((p) => (
                  <div key={p.name} className="contents">
                    <dt className="font-mono">{`{${p.name}}`}</dt>
                    <dd className="text-body text-ink-2">
                      {p.description}, such as “{p.sample}”
                    </dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          ) : null}
        </Card>
      </div>
      <ConfirmDialog
        open={resetting}
        onOpenChange={setResetting}
        title="Go back to the supplied wording?"
        description={
          <>
            Your wording is replaced by: “{notice.builtIn.title}. {notice.builtIn.message}”
          </>
        }
        confirmLabel="Go back to it"
        onConfirm={async () => {
          try {
            const { data } = await api.fetch.DELETE(`${NOTICES}/{code}`, { params });
            toast.success('The supplied wording is back');
            store(data);
          } catch (e) {
            toast.error(userMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}
