'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Download, Eye } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Alert, Badge, Skeleton, type Tone } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { FileView, saveFile } from '@/features/content/shared';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime, formatKes } from '@/lib/format';
import { EXAM_KINDS } from './store';

type Purchase = components['schemas']['PurchasedPaperView'];
type SchemeRequest = components['schemas']['MarkingSchemeRequestView'];
type SchemeStatus = components['schemas']['MarkingSchemeRequestStatus'];

const PURCHASES = '/api/v1/me/purchases';
const REQUESTS = '/api/v1/me/marking-scheme-requests';

const OPEN: readonly SchemeStatus[] = ['UnderReview', 'AwaitingPayment'];

export const SCHEME_STATUS: Record<SchemeStatus, { label: string; tone: Tone }> = {
  UnderReview: { label: 'Being reviewed', tone: 'info' },
  AwaitingPayment: { label: 'Waiting for payment', tone: 'warning' },
  Fulfilled: { label: 'Ready', tone: 'success' },
  Declined: { label: 'Declined', tone: 'danger' },
  Cancelled: { label: 'Withdrawn', tone: 'neutral' },
};

/** "End of term · Term 2 2026 · Paper 1 · Grade 8 · Mathematics" */
function purchaseFacts(p: Purchase): string {
  const e = p.exam;
  return [
    e ? EXAM_KINDS[e.kind] : null,
    e
      ? e.term != null
        ? `Term ${Number(e.term)} ${Number(e.year)}`
        : String(Number(e.year))
      : null,
    e?.paperNumber != null ? `Paper ${Number(e.paperNumber)}` : null,
    p.grades.length > 0 ? p.grades.map((g) => `Grade ${Number(g)}`).join(', ') : null,
    p.subjects.length > 0 ? p.subjects.map((s) => s.name).join(', ') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The papers the person bought: view them here, download personalised copies, and ask for marking schemes. */
export function MyPurchases() {
  const api = useApi();
  const purchases = api.query.useQuery('get', PURCHASES);
  const requests = api.query.useQuery('get', REQUESTS);

  const latest = new Map<string, SchemeRequest>();
  for (const r of [...(requests.data ?? [])].sort((a, b) =>
    a.requestedAt.localeCompare(b.requestedAt)
  ))
    latest.set(r.paperId, r);

  return (
    <>
      <PageHeader
        title="My papers"
        description="Papers you bought. Each copy carries your name, contact and order number. Viewing here is unlimited; downloads are limited per paper."
      />
      {purchases.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : purchases.isError ? (
        <ErrorState error={purchases.error} onRetry={() => void purchases.refetch()} />
      ) : purchases.data.length === 0 ? (
        <EmptyState
          title="No papers yet"
          action={
            <Button asChild>
              <NextLink href="/exams">Browse exam papers</NextLink>
            </Button>
          }
        >
          Papers you buy appear here once the payment is confirmed.
        </EmptyState>
      ) : (
        <ul className="divide-line border-line bg-paper flex max-w-4xl flex-col divide-y rounded-lg border">
          {purchases.data.map((p) => (
            <PurchaseRow
              key={p.paperId}
              purchase={p}
              request={latest.get(p.paperId)}
              requestsReady={!requests.isPending}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function PurchaseRow({
  purchase: p,
  request,
  requestsReady,
}: {
  purchase: Purchase;
  request: SchemeRequest | undefined;
  requestsReady: boolean;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [downloading, setDownloading] = useState(false);
  const left = Number(p.downloadsLeft ?? Number(p.downloadLimit) - Number(p.downloadsUsed));
  const facts = purchaseFacts(p);

  async function download() {
    setDownloading(true);
    try {
      const { data } = await api.fetch.GET('/api/v1/me/purchases/{paperId}/link', {
        params: { path: { paperId: p.paperId }, query: { mode: 'Download' } },
      });
      if (data) await saveFile(api, data, `${p.title} (${p.orderReference ?? p.reference}).pdf`);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setDownloading(false);
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', PURCHASES).queryKey,
      });
    }
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-body-l text-ink font-semibold">{p.title}</h2>
        {facts ? <p className="text-body-s text-ink-2">{facts}</p> : null}
        <p className="text-body-s text-ink-3">
          {p.product ? `${p.product} · ` : ''}
          {p.orderReference ? `Order ${p.orderReference} · ` : ''}
          Since {formatDate(p.heldSince)} · <span className="font-mono">{p.reference}</span>
        </p>
      </div>
      {p.available ? (
        <div className="flex flex-wrap items-center gap-2">
          <ViewPaper purchase={p} />
          <Button
            variant="secondary"
            size="sm"
            loading={downloading}
            disabled={left <= 0}
            leadingIcon={<Download aria-hidden="true" />}
            aria-label={`Download ${p.title}`}
            onClick={() => void download()}
          >
            Download
          </Button>
          <span className="text-body-s text-ink-2">
            {left <= 0
              ? 'No downloads left. You can still view it here.'
              : `${left} of ${Number(p.downloadLimit)} downloads left`}
          </span>
        </div>
      ) : (
        <Badge tone="warning" className="self-start">
          Being revised: back soon
        </Badge>
      )}
      {p.hasMarkingScheme && requestsReady ? <SchemeStanding paper={p} request={request} /> : null}
    </li>
  );
}

function ViewPaper({ purchase: p }: { purchase: Purchase }) {
  const api = useApi();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" leadingIcon={<Eye aria-hidden="true" />} aria-label={`View ${p.title}`}>
          View
        </Button>
      </DialogTrigger>
      <DialogContent
        title={p.title}
        description="Your personal copy. Viewing isn't counted."
        size="lg"
      >
        <FileView
          viewKey={p.paperId}
          title={p.title}
          load={async () =>
            (
              await api.fetch.GET('/api/v1/me/purchases/{paperId}/link', {
                params: { path: { paperId: p.paperId }, query: { mode: 'View' } },
              })
            ).data
          }
        />
      </DialogContent>
    </Dialog>
  );
}

/** The marking scheme for a bought paper: ask for it, or where the request stands. */
function SchemeStanding({
  paper,
  request,
}: {
  paper: Purchase;
  request: SchemeRequest | undefined;
}) {
  if (!request || request.status === 'Cancelled' || request.status === 'Declined')
    return (
      <div className="flex flex-wrap items-center gap-2">
        <RequestScheme paper={paper} />
        {request?.status === 'Declined' ? (
          <span className="text-body-s text-ink-2">
            Your last request was declined
            {request.declineReason ? `: ${request.declineReason}` : '.'}
          </span>
        ) : null}
      </div>
    );
  return (
    <p className="text-body-s text-ink-2 flex flex-wrap items-center gap-2">
      <span>Marking scheme:</span>
      <Badge tone={SCHEME_STATUS[request.status].tone}>{SCHEME_STATUS[request.status].label}</Badge>
      <TextLink href="/account/marking-schemes">See your requests</TextLink>
    </p>
  );
}

function RequestScheme({ paper }: { paper: Purchase }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.POST(REQUESTS, {
        body: { paperId: paper.paperId, forLearnerId: null, reason: reason.trim() || null },
      });
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', REQUESTS).queryKey,
      });
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', PURCHASES).queryKey,
      });
      setOpen(false);
      toast.success(
        data?.status === 'Fulfilled'
          ? 'Your marking scheme is ready in My papers.'
          : data?.status === 'AwaitingPayment'
            ? 'Approved. Pay the invoice to receive the marking scheme.'
            : 'Request sent. We review it and email you.'
      );
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger asChild>
        <Button
          variant="tertiary"
          size="sm"
          aria-label={`Ask for the marking scheme for ${paper.title}`}
        >
          Ask for the marking scheme
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Ask for the marking scheme"
        description={`For ${paper.title}. Depending on the paper and your account, it is released at once, after a review, or once a small invoice is paid. We email you at each step.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void send()}>
              Send the request
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field
            label="Why you need it"
            hint="Optional. Helps our reviewers, e.g. marking a learner's practice."
          >
            <Textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {error ? <Alert tone="danger">{error}</Alert> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** What happens next with a request, in a sentence. */
function nextStep(r: SchemeRequest) {
  switch (r.status) {
    case 'UnderReview':
      return r.reviewableFrom && new Date(r.reviewableFrom) > new Date()
        ? `Reviewed from ${formatDateTime(r.reviewableFrom)}. We email you when it's decided.`
        : "Waiting for a reviewer. We email you when it's decided.";
    case 'AwaitingPayment':
      return null;
    case 'Fulfilled':
      return `Released ${formatDate(r.fulfilledAt ?? r.decidedAt ?? r.requestedAt)}. Open it from My papers.`;
    case 'Declined':
      return r.declineReason ? `Declined: ${r.declineReason}` : 'Declined.';
    default:
      return 'You withdrew this request.';
  }
}

/** The person's marking-scheme requests, newest first, with what happens next and a way to withdraw open ones. */
export function MySchemeRequests() {
  const api = useApi();
  const queryClient = useQueryClient();
  const requests = api.query.useQuery('get', REQUESTS);
  const [busy, setBusy] = useState<string | null>(null);

  async function cancel(r: SchemeRequest) {
    setBusy(r.id);
    try {
      await api.fetch.POST('/api/v1/me/marking-scheme-requests/{id}/cancel', {
        params: { path: { id: r.id } },
      });
      await queryClient.invalidateQueries({
        queryKey: api.query.queryOptions('get', REQUESTS).queryKey,
      });
      toast.success('Request withdrawn.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Marking schemes"
        description="Your requests for marking schemes. Ask for one from a paper in My papers."
      />
      {requests.isPending ? (
        <Skeleton className="h-48 w-full max-w-3xl" />
      ) : requests.isError ? (
        <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
      ) : requests.data.length === 0 ? (
        <EmptyState
          title="No requests yet"
          action={
            <Button asChild>
              <NextLink href="/account/purchases">Go to My papers</NextLink>
            </Button>
          }
        >
          Papers with a marking scheme have an &quot;Ask for the marking scheme&quot; button.
        </EmptyState>
      ) : (
        <ul className="divide-line border-line bg-paper flex max-w-3xl flex-col divide-y rounded-lg border">
          {[...requests.data]
            .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
            .map((r) => (
              <li key={r.id} className="flex flex-col gap-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-body text-ink font-semibold">{r.paperTitle}</h2>
                  <Badge tone={SCHEME_STATUS[r.status].tone}>{SCHEME_STATUS[r.status].label}</Badge>
                </div>
                <p className="text-body-s text-ink-3">
                  Asked {formatDate(r.requestedAt)} ·{' '}
                  <span className="font-mono">{r.paperReference}</span>
                  {r.forLearnerName ? ` · for ${r.forLearnerName}` : ''}
                </p>
                {r.status === 'AwaitingPayment' ? (
                  <p className="text-body-s text-ink-2">
                    Approved. Pay {r.price != null ? formatKes(r.price) : 'the invoice'}
                    {r.orderReference ? ` (invoice ${r.orderReference})` : ''} to receive it.{' '}
                    {r.orderId ? (
                      <TextLink href={`/account/orders/${r.orderId}`}>Pay the invoice</TextLink>
                    ) : null}
                  </p>
                ) : (
                  <p className="text-body-s text-ink-2">{nextStep(r)}</p>
                )}
                {OPEN.includes(r.status) ? (
                  <Button
                    variant="neutral"
                    size="sm"
                    className="self-start"
                    loading={busy === r.id}
                    disabled={busy !== null}
                    onClick={() => void cancel(r)}
                    aria-label={`Withdraw the request for ${r.paperTitle}`}
                  >
                    Withdraw
                  </Button>
                ) : null}
              </li>
            ))}
        </ul>
      )}
    </>
  );
}
