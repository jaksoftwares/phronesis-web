'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { RadioGroup } from '@/components/ui/choice';
import {
  Alert,
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { usePermission } from '@/lib/session/session-provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime, formatTime } from '@/lib/format';
import { ATTENDANCE, BOOKING_STATUS } from './classes';
import { questionsHref } from './class-questions';

type IncidentStatus = components['schemas']['ClassIncidentStatus'];
type IncidentKind = components['schemas']['ClassIncidentKind'];

const INCIDENTS = '/api/v1/admin/class-incidents';

export const INCIDENT_KINDS: Record<IncidentKind, string> = {
  TeacherNoShow: 'Missed class',
  Concern: 'Concern',
};

export const INCIDENT_STATUS: Record<IncidentStatus, { label: string; tone: Tone }> = {
  Open: { label: 'Open', tone: 'warning' },
  Upheld: { label: 'Upheld', tone: 'danger' },
  Dismissed: { label: 'Dismissed', tone: 'neutral' },
};

const PARTY: Record<string, string> = {
  Learner: 'learner side',
  Teacher: 'teacher',
  Staff: 'staff',
  System: 'system',
};

/** Staff Console → Class incidents: missed classes and concerns, open ones oldest first. */
export function ClassIncidents() {
  const api = useApi();
  const [status, setStatus] = useState<IncidentStatus>('Open');
  const incidents = api.query.useQuery('get', INCIDENTS, { params: { query: { status } } });

  return (
    <>
      <PageHeader
        title="Class incidents"
        description="Reports that a teacher missed a class, and concerns raised by learners, guardians and teachers. Upholding a missed one-to-one class returns the learner's credit."
      />
      <div className="mb-6 max-w-xs">
        <Field label="Status">
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as IncidentStatus)}
            options={(Object.keys(INCIDENT_STATUS) as IncidentStatus[]).map((s) => ({
              value: s,
              label: INCIDENT_STATUS[s].label,
            }))}
          />
        </Field>
      </div>
      {incidents.isPending ? (
        <Skeleton className="h-64 w-full max-w-4xl" />
      ) : incidents.isError ? (
        <ErrorState error={incidents.error} onRetry={() => void incidents.refetch()} />
      ) : incidents.data.length === 0 ? (
        <EmptyState title={status === 'Open' ? 'Nothing to look into' : 'None yet'} />
      ) : (
        <ul className="divide-line border-line bg-paper flex max-w-4xl flex-col divide-y rounded-lg border">
          {incidents.data.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="flex flex-col gap-1">
                <TextLink
                  href={`/staff/classes/incidents/${i.id}`}
                  className="text-body font-semibold"
                >
                  {INCIDENT_KINDS[i.kind]}: {i.title}
                </TextLink>
                <p className="text-body-s text-ink-2">
                  Class {formatDateTime(i.sessionStartsAt)} · Teacher {i.teacher.name} · Raised by{' '}
                  {i.raisedByPerson.name} ({PARTY[i.raisedBy ?? ''] ?? 'unknown'}),{' '}
                  {formatDateTime(i.raisedAt)}
                </p>
              </div>
              <StatusPill tone={INCIDENT_STATUS[i.status].tone}>
                {INCIDENT_STATUS[i.status].label}
              </StatusPill>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Staff Console → one incident: what was said, the session record, and resolving it. */
export function ClassIncident({ id }: { id: string }) {
  const api = useApi();
  const moderates = usePermission('classes.questions');
  const queryClient = useQueryClient();
  const detail = api.query.useQuery('get', `${INCIDENTS}/{id}`, { params: { path: { id } } });
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (detail.isPending) return <Skeleton className="h-96 w-full max-w-4xl" />;
  if (detail.isError)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const { incident: i, bookings, joins } = detail.data;
  const noShow = i.kind === 'TeacherNoShow';
  // Group places use no session credit, and one already given back is not given again.
  const credit = bookings.some((b) => b.usedCredit && !b.creditReturned);
  const teacherJoined = joins.some((j) => j.party === 'Teacher');

  async function resolve() {
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${INCIDENTS}/{id}/resolve`, {
        params: { path: { id } },
        body: { upheld: outcome === 'uphold', note: note.trim() },
      });
      if (data)
        queryClient.setQueryData(
          api.query.queryOptions('get', `${INCIDENTS}/{id}`, { params: { path: { id } } }).queryKey,
          data
        );
      await queryClient.invalidateQueries({ queryKey: ['get', INCIDENTS] });
      toast.success(
        outcome === 'uphold'
          ? noShow
            ? `Upheld.${credit ? ' The learner got their credit back.' : ''}`
            : 'Upheld.'
          : 'Dismissed.'
      );
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: 'Class incidents', href: '/staff/classes/incidents' },
              { label: INCIDENT_KINDS[i.kind] },
            ]}
          />
        }
        title={`${INCIDENT_KINDS[i.kind]}: ${i.title}`}
        description={`Class ${formatDateTime(i.sessionStartsAt)} · Teacher ${i.teacher.name}`}
        actions={
          <StatusPill tone={INCIDENT_STATUS[i.status].tone}>
            {INCIDENT_STATUS[i.status].label}
          </StatusPill>
        }
      />
      <div className="flex max-w-4xl flex-col gap-6">
        <Card>
          <CardHeader
            title="What was reported"
            description={`By ${i.raisedByPerson.name} (${PARTY[i.raisedBy ?? ''] ?? 'unknown'}), ${formatDateTime(i.raisedAt)}`}
          />
          <CardBody>
            <p className="text-body text-ink whitespace-pre-line">{i.description}</p>
            {moderates ? (
              <p className="text-body-s mt-3">
                <TextLink href={questionsHref('staff', i.offeringId)}>
                  Questions and answers in this class
                </TextLink>
              </p>
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Session record" />
          <CardBody className="flex flex-col gap-4">
            {noShow ? (
              <Alert tone={teacherJoined ? 'warning' : 'info'}>
                {teacherJoined
                  ? 'The platform recorded the teacher opening this class.'
                  : 'The platform has no record of the teacher opening this class.'}
              </Alert>
            ) : null}
            <div className="flex flex-col gap-1">
              <h3 className="text-body text-ink font-semibold">Booked</h3>
              {bookings.length === 0 ? (
                <p className="text-body-s text-ink-3">No bookings.</p>
              ) : (
                <ul className="text-body-s text-ink-2 flex flex-col gap-1">
                  {bookings.map((b) => (
                    <li key={b.id}>
                      <span className="text-ink font-semibold">{b.learner.name}</span> ·{' '}
                      {BOOKING_STATUS[b.status].label}
                      {b.attendance ? ` · Marked ${ATTENDANCE[b.attendance]}` : ''}
                      {b.creditReturned ? ' · Credit returned' : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-body text-ink font-semibold">Joined through the platform</h3>
              {joins.length === 0 ? (
                <p className="text-body-s text-ink-3">No one.</p>
              ) : (
                <ul className="text-body-s text-ink-2 flex flex-col gap-1">
                  {joins.map((j, n) => (
                    <li key={n}>
                      {j.person.name} ({PARTY[j.party ?? ''] ?? 'unknown'}) at{' '}
                      {formatTime(j.joinedAt)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardBody>
        </Card>
        {i.status === 'Open' ? (
          <Card>
            <CardHeader title="Resolve" />
            <CardBody className="flex flex-col gap-4">
              <RadioGroup
                aria-label="Outcome"
                value={outcome}
                onValueChange={setOutcome}
                options={[
                  {
                    value: 'uphold',
                    label: 'Uphold',
                    description: noShow
                      ? `The teacher missed it and earns nothing for it.${credit ? ' The learner gets their credit back.' : ''}`
                      : 'The concern is founded. Follow it up with the people involved.',
                  },
                  { value: 'dismiss', label: 'Dismiss', description: 'Nothing more to do.' },
                ]}
              />
              <Field label="Note" required hint="Kept on the record with your name.">
                <Textarea
                  rows={3}
                  maxLength={2000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
              <div>
                <Button
                  loading={busy}
                  disabled={!outcome || !note.trim()}
                  onClick={() => void resolve()}
                >
                  Resolve incident
                </Button>
              </div>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardHeader
              title={INCIDENT_STATUS[i.status].label}
              description={
                i.resolvedBy && i.resolvedAt
                  ? `By ${i.resolvedBy.name}, ${formatDateTime(i.resolvedAt)}`
                  : undefined
              }
            />
            <CardBody>
              <p className="text-body text-ink whitespace-pre-line">{i.resolutionNote}</p>
            </CardBody>
          </Card>
        )}
      </div>
    </>
  );
}
