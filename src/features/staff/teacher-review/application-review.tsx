'use client';

import { useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Breadcrumbs } from '@/components/ui/navigation';
import { HistoryButton } from '@/features/audit/history';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { serverErrors, type Errors } from '@/features/people/details-forms';
import { countyName, subjectName, useReferenceData } from '@/features/people/reference';
import {
  DOCUMENT_STATUS,
  DOCUMENT_TYPES,
  type TeacherDocument,
} from '@/features/teaching/application';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime } from '@/lib/format';
import { DocumentViewer } from './document-viewer';
import { CHECKS, nairobiInstant, REVIEW_STATUS, toNairobiLocal } from './review-labels';

type Review = components['schemas']['TeacherApplicationReview'];
type ReviewCheck = components['schemas']['ReviewCheck'];
type Decision = components['schemas']['ReviewDecision'];

const PATH = '/api/v1/admin/teacher-applications/{applicationId}';

/** Saves an action's answer (the whole review) as the page's data. */
function useStoreReview(id: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return (review: Review | undefined) => {
    if (review)
      queryClient.setQueryData(
        api.query.queryOptions('get', PATH, { params: { path: { applicationId: id } } }).queryKey,
        review
      );
  };
}

/** Staff Console → one teacher application: everything a reviewer checks, and the decisions. */
export function ApplicationReview({ id }: { id: string }) {
  const api = useApi();
  const review = api.query.useQuery('get', PATH, { params: { path: { applicationId: id } } });

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: 'Teacher applications', href: '/staff/teacher-applications' },
          { label: review.data?.applicant.name ?? 'Application' },
        ]}
      />
      {review.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : review.isError ? (
        <ErrorState error={review.error} onRetry={() => void review.refetch()} />
      ) : (
        <ReviewPage id={id} review={review.data} />
      )}
    </>
  );
}

function ReviewPage({ id, review }: { id: string; review: Review }) {
  const inReview = review.status === 'UnderReview' || review.status === 'InterviewScheduled';
  const canAct = review.assignedToYou && inReview;
  const status = REVIEW_STATUS[review.status];

  return (
    <>
      <PageHeader
        title={review.applicant.name}
        description={review.applicant.email}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
            {review.isYourOwn ? null : (
              <HistoryButton
                kind="teacher"
                id={review.applicantUserId}
                name={review.applicant.name}
              />
            )}
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex min-w-0 flex-col gap-6">
          <AboutApplicant review={review} />
          <DocumentsCard id={id} review={review} canAct={canAct} />
          <HistoryCard review={review} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <AssignmentCard id={id} review={review} />
          {review.assignedToYou && !review.isYourOwn ? (
            <>
              <ChecklistCard id={id} review={review} canAct={canAct} />
              {inReview ? <InterviewCard id={id} review={review} /> : null}
              {inReview ? <DecisionCard id={id} review={review} /> : null}
            </>
          ) : null}
          {!review.isYourOwn ? <NotesCard id={id} review={review} /> : null}
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <dt className="text-body-s text-ink-3">{label}</dt>
      <dd className="text-body text-ink">{children}</dd>
    </div>
  );
}

function AboutApplicant({ review }: { review: Review }) {
  const reference = useReferenceData();
  const d = review.details;
  const byGrade = new Map<number, string[]>();
  for (const c of review.competences) {
    const grade = Number(c.grade);
    byGrade.set(grade, [...(byGrade.get(grade) ?? []), subjectName(reference.data, c.subjectCode)]);
  }
  return (
    <Card>
      <CardHeader title="About the applicant" />
      <CardBody className="flex flex-col gap-5">
        {d ? (
          <dl className="flex flex-col gap-3">
            <Row label="Date of birth">{formatDate(d.dateOfBirth)}</Row>
            <Row label="County">{countyName(reference.data, d.countyCode)}</Row>
            <Row label="Mobile number">{d.phoneNumber}</Row>
            <Row label="Teaching experience">
              {Number(d.yearsOfExperience)} {Number(d.yearsOfExperience) === 1 ? 'year' : 'years'}
            </Row>
            <Row label="TSC number">
              {d.tscNumber ?? <span className="text-ink-3">None given</span>}
            </Row>
            <Row label="Qualifications">
              <ul className="flex flex-col gap-1">
                {d.qualifications.map((q) => (
                  <li key={`${q.title}-${q.institution}`}>
                    {q.title}, {q.institution} ({Number(q.yearCompleted)})
                  </li>
                ))}
              </ul>
            </Row>
            <Row label="Subjects">
              <ul className="flex flex-col gap-1">
                {[...byGrade.entries()].map(([grade, subjects]) => (
                  <li key={grade}>
                    <span className="font-semibold">Grade {grade}:</span> {subjects.join(', ')}
                  </li>
                ))}
              </ul>
            </Row>
          </dl>
        ) : null}
        {d ? (
          <div className="flex flex-col gap-1">
            <h3 className="text-body-s text-ink-3">Introduction</h3>
            <p className="text-body text-ink whitespace-pre-line">{d.bio}</p>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function DocumentsCard({ id, review, canAct }: { id: string; review: Review; canAct: boolean }) {
  const api = useApi();
  const store = useStoreReview(id);
  const [viewing, setViewing] = useState<TeacherDocument | null>(null);
  const [turningDown, setTurningDown] = useState<TeacherDocument | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function accept(document: TeacherDocument) {
    setBusy(document.id);
    try {
      const { data } = await api.fetch.PUT(`${PATH}/documents/{documentId}/review`, {
        params: { path: { applicationId: id, documentId: document.id } },
        body: { accepted: true, note: null },
      });
      store(data);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Documents"
        description="Open each document to check it. Every opening is recorded."
      />
      <CardBody>
        <ul className="divide-line flex flex-col divide-y" aria-label="Documents">
          {review.documents.map((d) => (
            <li key={d.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex min-w-0 gap-3">
                <FileText className="text-crimson mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-body text-ink font-semibold">
                    {DOCUMENT_TYPES[d.type].label}
                  </span>
                  <span className="text-body-s text-ink-2 break-all">
                    {d.fileName} · uploaded {formatDate(d.uploadedAt)}
                  </span>
                  <div>
                    <StatusPill tone={DOCUMENT_STATUS[d.status].tone}>
                      {DOCUMENT_STATUS[d.status].label}
                    </StatusPill>
                  </div>
                  {d.reviewNote ? (
                    <p className="text-body-s text-ink-2">Reason given: {d.reviewNote}</p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pl-8">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setViewing(d)}
                  aria-label={`Open ${d.fileName}`}
                >
                  Open
                </Button>
                {canAct && d.status === 'Pending' ? (
                  <>
                    <Button
                      size="sm"
                      loading={busy === d.id}
                      onClick={() => void accept(d)}
                      aria-label={`Accept ${d.fileName}`}
                    >
                      Accept
                    </Button>
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => setTurningDown(d)}
                      aria-label={`Don't accept ${d.fileName}`}
                    >
                      Don&apos;t accept
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </CardBody>
      <DocumentViewer applicationId={id} document={viewing} onClose={() => setViewing(null)} />
      <NoteDialog
        open={turningDown !== null}
        onClose={() => setTurningDown(null)}
        title="Don't accept this document"
        description={
          turningDown
            ? `${turningDown.fileName}. The applicant will see your reason and can upload a replacement.`
            : undefined
        }
        label="Reason"
        hint="e.g. The photo is unreadable; please upload a clear scan."
        confirmLabel="Don't accept"
        onConfirm={async (note) => {
          const { data } = await api.fetch.PUT(`${PATH}/documents/{documentId}/review`, {
            params: { path: { applicationId: id, documentId: turningDown!.id } },
            body: { accepted: false, note },
          });
          store(data);
        }}
      />
    </Card>
  );
}

function AssignmentCard({ id, review }: { id: string; review: Review }) {
  const api = useApi();
  const store = useStoreReview(id);
  const [busy, setBusy] = useState(false);
  const decided = review.status === 'Approved' || review.status === 'Rejected';
  const label =
    review.status === 'Submitted' && (review.assignedToYou || !review.reviewer)
      ? 'Start review'
      : review.reviewer && !review.assignedToYou
        ? 'Take over this review'
        : null;

  async function assign() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${PATH}/assign`, {
        params: { path: { applicationId: id } },
      });
      store(data);
      toast.success('The application is assigned to you.');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <dl className="flex flex-col gap-2">
          <Row label="Reviewer">
            {review.assignedToYou ? 'You' : (review.reviewer?.name ?? 'Not assigned yet')}
          </Row>
          <Row label="Submitted">
            {review.submittedAt ? formatDateTime(review.submittedAt) : '–'}
            {Number(review.submissions) > 1 ? ` (submission ${Number(review.submissions)})` : ''}
          </Row>
          {review.decidedAt ? <Row label="Decided">{formatDateTime(review.decidedAt)}</Row> : null}
        </dl>
        {review.isYourOwn ? (
          <Alert tone="info" title="This is your own application">
            Another reviewer must review it.
          </Alert>
        ) : !decided && label && review.status !== 'ChangesRequested' ? (
          <div>
            <Button onClick={() => void assign()} loading={busy}>
              {label}
            </Button>
          </div>
        ) : null}
        {review.status === 'ChangesRequested' ? (
          <p className="text-body-s text-ink-2">
            Waiting for the applicant to make the changes and submit again.
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}

function ChecklistCard({ id, review, canAct }: { id: string; review: Review; canAct: boolean }) {
  const api = useApi();
  const store = useStoreReview(id);

  async function toggle(check: ReviewCheck, on: boolean) {
    const checks = review.checklist
      .filter((c) => (c.check === check ? on : c.done))
      .map((c) => c.check);
    try {
      const { data } = await api.fetch.PUT(`${PATH}/checklist`, {
        params: { path: { applicationId: id } },
        body: { checks },
      });
      store(data);
    } catch (e) {
      toast.error(userMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader title="Checklist" description="Tick each item once you have checked it." />
      <CardBody>
        <ul className="flex flex-col" aria-label="Checklist">
          {review.checklist.map((c) => (
            <li key={c.check}>
              <Checkbox
                label={CHECKS[c.check].label}
                description={CHECKS[c.check].hint}
                checked={c.done}
                disabled={!canAct}
                onCheckedChange={(on) => void toggle(c.check, on === true)}
              />
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function InterviewCard({ id, review }: { id: string; review: Review }) {
  const api = useApi();
  const store = useStoreReview(id);
  const [when, setWhen] = useState(review.interview ? toNairobiLocal(review.interview.at) : '');
  const [link, setLink] = useState(review.interview?.meetLink ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!when) found.at = 'Choose the date and time.';
    if (!link.trim()) found.meetLink = 'Paste the Google Meet link.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const { data } = await api.fetch.PUT(`${PATH}/interview`, {
        params: { path: { applicationId: id } },
        body: { at: nairobiInstant(when), meetLink: link.trim() },
      });
      store(data);
      toast.success(
        review.interview
          ? 'Interview moved. The applicant has been told.'
          : 'Interview arranged. The applicant has been invited.'
      );
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setErrors({ ...fields, meetLink: fields.meetLink ?? message ?? undefined });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Interview"
        description="Optional. Create the meeting in the Phronesis Google account, then paste its link."
      />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {review.interview ? (
            <p className="text-body-s text-ink-2">
              Arranged for{' '}
              <span className="text-ink font-semibold">{formatDateTime(review.interview.at)}</span>.
            </p>
          ) : null}
          <Field label="Date and time (Kenya time)" error={errors.at} required>
            <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
          <Field label="Google Meet link" error={errors.meetLink} required>
            <Input
              type="url"
              inputMode="url"
              placeholder="https://meet.google.com/abc-defg-hij"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
          </Field>
          <div>
            <Button type="submit" variant="secondary" loading={busy}>
              {review.interview ? 'Move the interview' : 'Invite to interview'}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

const DECISIONS: Record<
  Decision,
  { button: string; title: string; label: string; hint: string; done: string }
> = {
  RequestChanges: {
    button: 'Request changes',
    title: 'Request changes',
    label: 'What the applicant needs to change',
    hint: 'The applicant reads this. Be specific.',
    done: 'Changes requested. The applicant has been emailed.',
  },
  Approve: {
    button: 'Approve',
    title: 'Approve this application',
    label: 'Reason for approval',
    hint: 'Kept in the record and shown to the applicant.',
    done: 'Approved. The applicant has been emailed.',
  },
  Reject: {
    button: 'Reject',
    title: 'Reject this application',
    label: 'Reason',
    hint: 'The applicant reads this. Be clear and kind.',
    done: 'Rejected. The applicant has been emailed.',
  },
};

function DecisionCard({ id, review }: { id: string; review: Review }) {
  const api = useApi();
  const store = useStoreReview(id);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const blocked = review.approvalBlockers.length > 0;

  return (
    <Card>
      <CardHeader title="Decision" />
      <CardBody className="flex flex-col gap-4">
        {blocked ? (
          <div className="text-body-s text-ink-2 flex flex-col gap-1">
            <span className="text-ink font-semibold">Before approving:</span>
            <ul className="list-disc pl-5" aria-label="Before approving">
              {review.approvalBlockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button disabled={blocked} onClick={() => setDeciding('Approve')}>
            Approve
          </Button>
          <Button variant="secondary" onClick={() => setDeciding('RequestChanges')}>
            Request changes
          </Button>
          <Button variant="tertiary" onClick={() => setDeciding('Reject')}>
            Reject
          </Button>
        </div>
      </CardBody>
      <NoteDialog
        open={deciding !== null}
        onClose={() => setDeciding(null)}
        title={deciding ? DECISIONS[deciding].title : ''}
        label={deciding ? DECISIONS[deciding].label : ''}
        hint={deciding ? DECISIONS[deciding].hint : undefined}
        confirmLabel={deciding ? DECISIONS[deciding].button : ''}
        destructive={deciding === 'Reject'}
        onConfirm={async (note) => {
          const decision = deciding!;
          const { data } = await api.fetch.POST(`${PATH}/decision`, {
            params: { path: { applicationId: id } },
            body: { decision, note },
          });
          store(data);
          toast.success(DECISIONS[decision].done);
        }}
      />
    </Card>
  );
}

function NotesCard({ id, review }: { id: string; review: Review }) {
  const api = useApi();
  const store = useStoreReview(id);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return setError('Write the note first.');
    setError(null);
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${PATH}/notes`, {
        params: { path: { applicationId: id } },
        body: { text: text.trim() },
      });
      store(data);
      setText('');
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Internal notes"
        description="For reviewers only. The applicant never sees these."
      />
      <CardBody className="flex flex-col gap-4">
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <Field label="Add a note" error={error}>
            <Textarea
              rows={3}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <div>
            <Button type="submit" variant="secondary" size="sm" loading={busy}>
              Add note
            </Button>
          </div>
        </form>
        {review.notes.length > 0 ? (
          <ol className="flex flex-col gap-3" aria-label="Internal notes">
            {review.notes.map((n, i) => (
              <li key={`${n.at}-${i}`} className="border-line border-l-2 pl-3">
                <p className="text-body text-ink whitespace-pre-line">{n.text}</p>
                <p className="text-body-s text-ink-3">
                  {n.author} · {formatDateTime(n.at)}
                </p>
              </li>
            ))}
          </ol>
        ) : null}
      </CardBody>
    </Card>
  );
}

function HistoryCard({ review }: { review: Review }) {
  return (
    <Card>
      <CardHeader title="History" />
      <CardBody>
        <ol className="flex flex-col gap-4" aria-label="Application history">
          {review.history.map((h, i) => (
            <li key={`${h.at}-${i}`} className="flex flex-col gap-0.5">
              <span className="text-body text-ink font-semibold">
                {h.status === 'Draft'
                  ? 'Started'
                  : h.status === 'Submitted'
                    ? 'Submitted'
                    : REVIEW_STATUS[h.status].label}
              </span>
              <span className="text-body-s text-ink-3">
                {formatDateTime(h.at)} ·{' '}
                {h.byApplicant ? `by ${h.actor} (applicant)` : `by ${h.actor}`}
              </span>
              {h.note ? (
                <p className="text-body-s text-ink-2 mt-1 whitespace-pre-line">{h.note}</p>
              ) : null}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

/** Asks for the words the applicant (or the record) will keep, then runs the action. */
function NoteDialog({
  open,
  onClose,
  title,
  description,
  label,
  hint,
  confirmLabel,
  destructive = false,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  label: string;
  hint?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!note.trim()) return setError('Explain the reason, so the applicant knows what to do.');
    setBusy(true);
    try {
      await onConfirm(note.trim());
      setNote('');
      setError(null);
      onClose();
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setError(fields.note ?? message ?? 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      {open ? (
        <DialogContent title={title} description={description}>
          <form onSubmit={confirm} noValidate className="flex flex-col gap-4">
            <Field label={label} hint={hint} error={error} required>
              <Textarea
                rows={5}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            <div className="flex flex-wrap justify-end gap-3">
              <DialogClose asChild>
                <Button variant="neutral" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                variant={destructive ? 'destructive' : 'primary'}
                loading={busy}
              >
                {confirmLabel}
              </Button>
            </div>
          </form>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
