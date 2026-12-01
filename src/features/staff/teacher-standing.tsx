'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import {
  Card,
  CardBody,
  CardHeader,
  Skeleton,
  StatusPill,
  type Tone,
} from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { serverErrors } from '@/features/people/details-forms';
import { isApiError } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';

type Standing = components['schemas']['TeacherStandingResponse'];
type Action = components['schemas']['StandingAction'];
type TeacherStatus = components['schemas']['TeacherStatus'];

const PATH = '/api/v1/admin/teachers/{userId}';

export const TEACHER_STATUS: Record<TeacherStatus, { label: string; tone: Tone }> = {
  Applicant: { label: 'Applying', tone: 'neutral' },
  Verified: { label: 'Approved, onboarding not started', tone: 'info' },
  Onboarding: { label: 'Onboarding', tone: 'info' },
  Active: { label: 'Active', tone: 'success' },
  Suspended: { label: 'Suspended', tone: 'warning' },
  Revoked: { label: 'Revoked', tone: 'danger' },
};

const ACTIONS: Record<Action, { button: string; title: string; hint: string; done: string }> = {
  Suspend: {
    button: 'Suspend teaching',
    title: 'Suspend this teacher',
    hint: 'The teacher is told this reason. They keep their account but cannot teach until reinstated.',
    done: 'Suspended. The teacher has been emailed.',
  },
  Reinstate: {
    button: 'Lift the suspension',
    title: 'Lift the suspension',
    hint: 'The teacher returns to where they were before the suspension.',
    done: 'Suspension lifted. The teacher has been emailed.',
  },
  Revoke: {
    button: 'Revoke approval',
    title: 'Revoke this teacher’s approval',
    hint: 'This is permanent: the teacher can never teach on Phronesis again. The teacher is told this reason.',
    done: 'Approval revoked. The teacher has been emailed.',
  },
};

/** Staff Console → a user who teaches: their standing, and suspension, reinstatement or revocation. */
export function TeacherStandingCard({ userId }: { userId: string }) {
  const api = useApi();
  const standing = api.query.useQuery(
    'get',
    PATH,
    { params: { path: { userId } } },
    { retry: false }
  );

  if (standing.isPending) return <Skeleton className="h-32 w-full" />;
  if (standing.isError) {
    if (isApiError(standing.error) && standing.error.status === 404)
      return (
        <Card>
          <CardHeader title="Teaching" />
          <CardBody>
            <p className="text-body text-ink-2">Hasn&apos;t started an application to teach.</p>
          </CardBody>
        </Card>
      );
    return <ErrorState error={standing.error} onRetry={() => void standing.refetch()} />;
  }
  return <StandingDetails userId={userId} standing={standing.data} />;
}

function StandingDetails({ userId, standing }: { userId: string; standing: Standing }) {
  const [acting, setActing] = useState<Action | null>(null);
  const status = TEACHER_STATUS[standing.status];

  return (
    <Card>
      <CardHeader
        title="Teaching"
        description="Each change is recorded in the audit log with your name, and the teacher is emailed."
      />
      <CardBody className="flex flex-col gap-4">
        <dl className="grid gap-3 sm:grid-cols-[11rem_1fr]">
          <dt className="text-body-s text-ink-3">Standing</dt>
          <dd>
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </dd>
          <dt className="text-body-s text-ink-3">Teacher agreement</dt>
          <dd className="text-body text-ink">
            {standing.agreementAcceptedAt
              ? `Accepted ${formatDate(standing.agreementAcceptedAt)}`
              : 'Not accepted'}
          </dd>
          <dt className="text-body-s text-ink-3">Onboarding fee</dt>
          <dd className="text-body text-ink">
            {standing.onboardingFeePaidAt
              ? `Paid ${formatDate(standing.onboardingFeePaidAt)}`
              : 'Not paid'}
          </dd>
          {standing.reason ? (
            <>
              <dt className="text-body-s text-ink-3">Latest change</dt>
              <dd className="text-body text-ink">
                {standing.reason}
                <span className="text-body-s text-ink-3 block">
                  {standing.changedBy ? `${standing.changedBy}, ` : ''}
                  {standing.changedAt ? formatDate(standing.changedAt) : ''}
                </span>
              </dd>
            </>
          ) : null}
        </dl>
        <div className="flex flex-wrap gap-3">
          {standing.canSuspend ? (
            <Button variant="secondary" onClick={() => setActing('Suspend')}>
              {ACTIONS.Suspend.button}
            </Button>
          ) : null}
          {standing.canReinstate ? (
            <Button variant="secondary" onClick={() => setActing('Reinstate')}>
              {ACTIONS.Reinstate.button}
            </Button>
          ) : null}
          {standing.canRevoke ? (
            <Button variant="destructive" onClick={() => setActing('Revoke')}>
              {ACTIONS.Revoke.button}
            </Button>
          ) : null}
        </div>
      </CardBody>
      <ReasonDialog userId={userId} action={acting} onClose={() => setActing(null)} />
    </Card>
  );
}

function ReasonDialog({
  userId,
  action,
  onClose,
}: {
  userId: string;
  action: Action | null;
  onClose: () => void;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!action) return;
    if (!reason.trim())
      return setError('Give the reason. The teacher is told, and it is kept in the record.');
    setBusy(true);
    try {
      const { data } = await api.fetch.POST(`${PATH}/standing`, {
        params: { path: { userId } },
        body: { action, reason: reason.trim() },
      });
      queryClient.setQueryData(
        api.query.queryOptions('get', PATH, { params: { path: { userId } } }).queryKey,
        data
      );
      toast.success(ACTIONS[action].done);
      setReason('');
      setError(null);
      onClose();
    } catch (e) {
      const { fields, message } = serverErrors(e);
      setError(fields.reason ?? message ?? null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={action !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      {action ? (
        <DialogContent title={ACTIONS[action].title} description={ACTIONS[action].hint}>
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <Field label="Reason" error={error} required>
              <Textarea
                rows={4}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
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
                variant={action === 'Revoke' ? 'destructive' : 'primary'}
                loading={busy}
              >
                {ACTIONS[action].button}
              </Button>
            </div>
          </form>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
