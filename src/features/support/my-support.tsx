'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { RadioGroup } from '@/components/ui/choice';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs, Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { Composer, FilePicker, Thread, ticketForm } from './conversation';
import {
  CATEGORIES,
  likelyCategory,
  MY_STATUS,
  type MyTicket,
  type TicketCategory,
} from './support';

const MINE = '/api/v1/me/support-tickets';

/** Help: the person's requests, most recently active first. */
export function MySupport() {
  const api = useApi();
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', MINE, { params: { query: { page } } });
  const pagination = list.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Help"
        description="Ask the Phronesis help desk anything, and follow your requests here."
        actions={
          <Button asChild leadingIcon={<Plus aria-hidden="true" />}>
            <NextLink href="/support/new">Ask for help</NextLink>
          </Button>
        }
      />
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-3xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title="No requests yet">
          When you ask for help, your conversation with us appears here.
        </EmptyState>
      ) : (
        <div className="flex max-w-3xl flex-col gap-4">
          <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
            {list.data.data.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <TextLink href={`/support/${t.id}`} className="text-body font-semibold">
                    {t.subject}
                  </TextLink>
                  <p className="text-body-s text-ink-2">
                    {t.reference} · {CATEGORIES[t.category]} · Last activity{' '}
                    {formatDateTime(t.lastActivityAt)}
                  </p>
                </div>
                <StatusPill tone={MY_STATUS[t.status].tone}>{MY_STATUS[t.status].label}</StatusPill>
              </li>
            ))}
          </ul>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="requests"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** Help → Ask for help. `page` is where they were when they chose "Get help". */
export function NewTicket({ page }: { page: string | null }) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<TicketCategory | ''>(likelyCategory(page));
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const missing: Record<string, string[]> = {};
    if (!category) missing.category = ['Choose what it is about.'];
    if (!subject.trim()) missing.subject = ['Give your request a short subject.'];
    if (!body.trim()) missing.body = ['Tell us what you need help with.'];
    setErrors(missing);
    setRefused(null);
    if (Object.keys(missing).length > 0) return;

    setBusy(true);
    try {
      const fields = {
        category,
        subject: subject.trim(),
        body: body.trim(),
        ...(page ? { pagePath: page } : {}),
      };
      const { data } = await api.fetch.POST(MINE, {
        body: {} as never,
        bodySerializer: () => ticketForm(fields, files),
      });
      toast.success(`Sent. Your reference is ${data!.reference}.`);
      await queryClient.invalidateQueries({ queryKey: ['get', MINE] });
      router.replace(`/support/${data!.id}`);
    } catch (e) {
      if (isApiError(e) && Object.keys(e.fieldErrors).length > 0) setErrors(e.fieldErrors);
      else setRefused(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Ask for help"
        description="Tell us what you need. We reply here, and let you know when we do."
        breadcrumbs={
          <Breadcrumbs items={[{ label: 'Help', href: '/support' }, { label: 'Ask for help' }]} />
        }
      />
      <Card className="max-w-3xl">
        <CardBody>
          <form className="flex flex-col gap-5" onSubmit={(e) => void submit(e)} noValidate>
            {refused ? <Alert tone="danger">{refused}</Alert> : null}
            <Field label="What is it about?" required error={errors.category?.[0]}>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as TicketCategory)}
                options={(Object.keys(CATEGORIES) as TicketCategory[]).map((c) => ({
                  value: c,
                  label: CATEGORIES[c],
                }))}
              />
            </Field>
            <Field label="Subject" required error={errors.subject?.[0]}>
              <Input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <Field
              label="Your message"
              hint="Never send us your password or M-PESA PIN. We don’t need them."
              required
              error={errors.body?.[0]}
            >
              <Textarea
                rows={7}
                value={body}
                maxLength={5000}
                onChange={(e) => setBody(e.target.value)}
              />
            </Field>
            <FilePicker
              files={files}
              onChange={setFiles}
              disabled={busy}
              error={errors.files?.[0]}
            />
            {page ? (
              <p className="text-body-s text-ink-2">
                We’ll include the page you were on: <span className="font-mono">{page}</span>
              </p>
            ) : null}
            <div>
              <Button type="submit" loading={busy}>
                Send
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </>
  );
}

/** Help → one request: the conversation, replying, closing and rating. */
export function MyTicketPage({ id }: { id: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const options = { params: { path: { id } } };
  const ticket = api.query.useQuery('get', `${MINE}/{id}`, options);

  if (ticket.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />;
  if (ticket.isError)
    return <ErrorState error={ticket.error} onRetry={() => void ticket.refetch()} />;
  const t = ticket.data;

  async function saved(next: MyTicket) {
    queryClient.setQueryData(api.query.queryOptions('get', `${MINE}/{id}`, options).queryKey, next);
    await queryClient.invalidateQueries({ queryKey: ['get', MINE] });
  }

  async function reply(body: string, files: readonly File[]) {
    const { data } = await api.fetch.POST(`${MINE}/{id}/messages`, {
      ...options,
      body: {} as never,
      bodySerializer: () => ticketForm({ body }, files),
    });
    toast.success('Reply sent.');
    await saved(data!);
  }

  return (
    <>
      <PageHeader
        title={t.subject}
        description={`${t.reference} · ${CATEGORIES[t.category]} · Sent ${formatDateTime(t.createdAt)}`}
        breadcrumbs={
          <Breadcrumbs items={[{ label: 'Help', href: '/support' }, { label: t.reference }]} />
        }
        actions={t.status === 'Closed' ? null : <CloseTicket id={t.id} onClosed={saved} />}
      />
      <div className="flex max-w-3xl flex-col gap-6">
        <div>
          <StatusPill tone={MY_STATUS[t.status].tone}>{MY_STATUS[t.status].label}</StatusPill>
        </div>
        {t.canRate ? <RateTicket id={t.id} onRated={saved} /> : null}
        {t.rating ? (
          <p className="text-body-s text-ink-2">
            You rated this help {Number(t.rating)} out of 5. Thank you.
          </p>
        ) : null}
        <Thread
          messages={t.messages}
          load={async (a) => {
            const { data } = await api.fetch.GET(`${MINE}/{id}/attachments/{attachmentId}`, {
              params: { path: { id, attachmentId: a.id } },
              parseAs: 'blob',
            });
            return data as unknown as Blob;
          }}
        />
        {t.canReply ? (
          <Card>
            <CardBody>
              <Composer
                label="Your reply"
                hint={
                  t.status === 'Resolved'
                    ? 'Still need help? Replying opens this request again.'
                    : undefined
                }
                submitLabel="Send reply"
                send={reply}
              />
            </CardBody>
          </Card>
        ) : (
          <Alert tone="info">
            This request is closed. <TextLink href="/support/new">Ask for help</TextLink> if you
            need anything else.
          </Alert>
        )}
      </div>
    </>
  );
}

function CloseTicket({ id, onClosed }: { id: string; onClosed: (t: MyTicket) => Promise<void> }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function close() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${MINE}/{id}/close`, { params: { path: { id } } });
      setOpen(false);
      toast.success('Request closed.');
      await onClosed(data!);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="neutral" onClick={() => setOpen(true)}>
        Close request
      </Button>
      <DialogContent
        title="Close this request?"
        description="Do this when you no longer need help. A closed request can’t be reopened, but you can always start a new one."
        footer={
          <>
            <Button variant="neutral" disabled={busy} onClick={() => setOpen(false)}>
              Keep it open
            </Button>
            <Button loading={busy} onClick={() => void close()}>
              Close request
            </Button>
          </>
        }
      />
    </Dialog>
  );
}

const RATINGS = [
  { value: '5', label: '5: Excellent' },
  { value: '4', label: '4: Good' },
  { value: '3', label: '3: Okay' },
  { value: '2', label: '2: Poor' },
  { value: '1', label: '1: Very poor' },
];

function RateTicket({ id, onRated }: { id: string; onRated: (t: MyTicket) => Promise<void> }) {
  const api = useApi();
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  async function rate() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${MINE}/{id}/rating`, {
        params: { path: { id } },
        body: { rating: Number(rating), comment: comment.trim() || null },
      });
      toast.success('Thank you for telling us.');
      await onRated(data!);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="How was our help?" />
      <CardBody className="flex flex-col gap-4">
        <RadioGroup
          aria-label="Rating"
          value={rating}
          onValueChange={setRating}
          options={RATINGS}
        />
        <Field label="Anything to add?" optionalText="optional">
          <Textarea
            rows={3}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </Field>
        <div>
          <Button variant="secondary" loading={busy} disabled={!rating} onClick={() => void rate()}>
            Send rating
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
