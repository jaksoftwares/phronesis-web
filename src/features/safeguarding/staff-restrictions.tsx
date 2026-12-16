'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Card, CardBody, CardHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { TextLink } from '@/components/ui/link';
import { Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { RESOURCE_TYPES } from '@/features/content/content';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDateTime } from '@/lib/format';
import { usePermission } from '@/lib/session/session-provider';
import { RESTRICTIONS, until, type Restriction, type Takedown } from './safeguarding';
import { RestrictButton } from './staff-actions';

const RESTRICTED = '/api/v1/admin/restrictions';
const TAKEDOWNS = '/api/v1/admin/takedowns';

/** Restrictions with who set them and why, and lifting those in force. */
export function RestrictionRows({
  restrictions,
  named = true,
  onChanged,
}: {
  restrictions: readonly Restriction[];
  /** Leave out the person's name where the page is already about them. */
  named?: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const api = useApi();
  const opensUsers = usePermission('users.view');
  const opensConcerns = usePermission('safeguarding.concerns');
  const mayLift = usePermission('safeguarding.restrict');
  const [lifting, setLifting] = useState<Restriction | null>(null);

  return (
    <>
      <ul className="divide-line flex flex-col divide-y">
        {restrictions.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-body text-ink font-semibold">
                {named ? (
                  <>
                    {opensUsers ? (
                      <TextLink href={`/staff/users/${r.userId}`}>{r.personName}</TextLink>
                    ) : (
                      r.personName
                    )}
                    {': '}
                  </>
                ) : null}
                {RESTRICTIONS[r.kind].label}
              </p>
              <p className="text-body text-ink break-words whitespace-pre-line">{r.reason}</p>
              <p className="text-body-s text-ink-2">
                By {r.imposedBy}, {formatDateTime(r.startsAt)} ·{' '}
                {r.liftedAt
                  ? `Lifted by ${r.liftedBy ?? 'staff'}, ${formatDateTime(r.liftedAt)}`
                  : until(r.endsAt)}
                {r.concernId && opensConcerns ? (
                  <>
                    {' · '}
                    <TextLink href={`/staff/concerns/${r.concernId}`}>The concern</TextLink>
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <StatusPill tone={r.active ? 'warning' : 'neutral'}>
                {r.active ? 'In force' : 'Ended'}
              </StatusPill>
              {r.active && mayLift ? (
                <Button
                  size="sm"
                  variant="neutral"
                  onClick={() => setLifting(r)}
                  aria-label={`Lift “${RESTRICTIONS[r.kind].label}” for ${r.personName}`}
                >
                  Lift
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {lifting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setLifting(null)}
          title="Lift this restriction?"
          description={`${lifting.personName} can ${RESTRICTIONS[lifting.kind].cannot} again, and is told.`}
          confirmLabel="Lift restriction"
          onConfirm={async () => {
            try {
              await api.fetch.POST(`${RESTRICTED}/{id}/lift`, {
                params: { path: { id: lifting.id } },
              });
              toast.success('Lifted.');
              await onChanged();
            } catch (e) {
              toast.error(userMessage(e));
              throw e;
            }
          }}
        />
      ) : null}
    </>
  );
}

/** Staff Console → Restrictions: who can't do what, newest first. */
export function RestrictionsList() {
  const [activeOnly, setActiveOnly] = useState(true);
  const [page, setPage] = useState(1);
  const list = useApi().query.useQuery('get', RESTRICTED, {
    params: { query: { active: activeOnly || undefined, page } },
  });
  const pagination = list.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Restrictions"
        description="People who can’t do something for now. Add a restriction from the person’s page, or from a concern about them."
      />
      <div className="mb-4">
        <Checkbox
          label="In force only"
          checked={activeOnly}
          onCheckedChange={(on) => {
            setActiveOnly(on === true);
            setPage(1);
          }}
        />
      </div>
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-5xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title={activeOnly ? 'Nobody is restricted' : 'No restrictions yet'} />
      ) : (
        <div className="flex max-w-5xl flex-col gap-4">
          <div className="border-line bg-paper rounded-lg border">
            <RestrictionRows restrictions={list.data.data} onChanged={() => list.refetch()} />
          </div>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="restrictions"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** On a person's page: what they can't do, past restrictions, and adding one. */
export function PersonRestrictionsCard({ person }: { person: { id: string; name: string } }) {
  const list = useApi().query.useQuery('get', RESTRICTED, {
    params: { query: { user: person.id } },
  });

  return (
    <Card>
      <CardHeader
        title="Restrictions"
        description="Stops one thing while the rest of the account works."
        action={<RestrictButton person={person} onDone={() => list.refetch()} />}
      />
      {list.isSuccess && list.data.data.length > 0 ? (
        <RestrictionRows
          restrictions={list.data.data}
          named={false}
          onChanged={() => list.refetch()}
        />
      ) : (
        <CardBody>
          {list.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <p className="text-body-s text-ink-2">None.</p>
          )}
        </CardBody>
      )}
    </Card>
  );
}

const PENDING = 'pending';

/** Staff Console → Takedowns: resources hidden while staff look into them, and those hidden for good. */
export function Takedowns() {
  const api = useApi();
  const opensContent = usePermission('content.manage');
  const [show, setShow] = useState(PENDING);
  const [page, setPage] = useState(1);
  const [deciding, setDeciding] = useState<{ takedown: Takedown; restore: boolean } | null>(null);
  const list = api.query.useQuery('get', TAKEDOWNS, {
    params: { query: { pending: show === PENDING || undefined, page } },
  });
  const pagination = list.data?.meta.pagination;

  async function decide({ takedown, restore }: { takedown: Takedown; restore: boolean }) {
    try {
      await api.fetch.POST(
        restore ? `${TAKEDOWNS}/{resourceId}/restore` : `${TAKEDOWNS}/{resourceId}/withdraw`,
        { params: { path: { resourceId: takedown.resourceId } } }
      );
      toast.success(restore ? 'It is back.' : 'Hidden for good.');
      await list.refetch();
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
  }

  return (
    <>
      <PageHeader
        title="Takedowns"
        description="Resources hidden from everyone. Take one down from its page under Content, or from a concern about it."
      />
      <div className="mb-6 max-w-xs">
        <Field label="Show">
          <Select
            value={show}
            onValueChange={(v) => {
              setShow(v);
              setPage(1);
            }}
            options={[
              { value: PENDING, label: 'Waiting for a decision' },
              { value: 'all', label: 'All takedowns' },
            ]}
          />
        </Field>
      </div>
      {list.isPending ? (
        <Skeleton className="h-64 w-full max-w-5xl" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title={show === PENDING ? 'Nothing is waiting' : 'No takedowns yet'} />
      ) : (
        <div className="flex max-w-5xl flex-col gap-4">
          <ul className="divide-line border-line bg-paper flex flex-col divide-y rounded-lg border">
            {list.data.data.map((t) => (
              <li key={t.resourceId} className="flex flex-col gap-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-body text-ink font-semibold">
                    {opensContent ? (
                      <TextLink href={`/staff/content/${t.resourceId}`}>{t.title}</TextLink>
                    ) : (
                      t.title
                    )}
                  </p>
                  <StatusPill tone={t.final ? 'danger' : 'warning'}>
                    {t.final ? 'Hidden for good' : 'Waiting for a decision'}
                  </StatusPill>
                </div>
                <p className="text-body text-ink break-words whitespace-pre-line">{t.reason}</p>
                <p className="text-body-s text-ink-2">
                  {t.reference} · {RESOURCE_TYPES[t.type].label} · By {t.authorName} · Taken down by{' '}
                  {t.takenDownBy}, {formatDateTime(t.takenDownAt)}
                </p>
                {t.final ? null : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setDeciding({ takedown: t, restore: true })}
                      aria-label={`Put back ${t.title}`}
                    >
                      Put it back
                    </Button>
                    <Button
                      size="sm"
                      variant="neutral"
                      onClick={() => setDeciding({ takedown: t, restore: false })}
                      aria-label={`Keep ${t.title} hidden for good`}
                    >
                      Keep it hidden for good
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {pagination && Number(pagination.totalPages) > 1 ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="takedowns"
            />
          ) : null}
        </div>
      )}
      {deciding ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDeciding(null)}
          title={deciding.restore ? 'Put it back?' : 'Keep it hidden for good?'}
          description={
            deciding.restore
              ? `${deciding.takedown.title} goes back to how it was. The authors are told.`
              : `${deciding.takedown.title} can never come back. The authors are told.`
          }
          confirmLabel={deciding.restore ? 'Put it back' : 'Hide for good'}
          tone={deciding.restore ? 'default' : 'destructive'}
          onConfirm={() => decide(deciding)}
        />
      ) : null}
    </>
  );
}
