'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { formatDate, formatDateTime } from '@/lib/format';
import { useSession } from '@/lib/session/session-provider';
import { studioHref, studioPath, type Resource, type StudioMode } from './content';

const MAX_CO_AUTHORS = 5;
const RECENT = 10;

/** What each recorded change was, as "<name> <did this>". */
const ACTIONS: Record<string, string> = {
  'content.resource_create': 'started the resource',
  'content.resource_update': 'changed the details',
  'content.resource_classify': 'changed the grades and topics',
  'content.resource_submit': 'sent it for review',
  'content.resource_archive': 'withdrew it',
  'content.resource_publish': 'published it',
  'content.resource_schedule': 'scheduled it',
  'content.resource_unschedule': 'took it off the schedule',
  'content.version_start': 'started a new version',
  'content.file_upload': 'added a file',
  'content.video_upload': 'added a video',
  'content.licence_set': 'set the licence',
  'content.rights_evidence': 'added proof of permission',
  'content.access_set': 'set who can open it',
  'content.featured_set': 'changed whether it is featured',
  'content.exam_set': 'changed the exam details',
  'content.marking_scheme_link': 'linked the marking scheme',
  'content.comment': 'wrote in the conversation',
  'content.co_author_add': 'added a co-author',
};

/** "A", "A and B" or "A, B and C": everyone credited for a resource, lead author first. */
export function authorsLabel(r: {
  author: { name: string };
  coAuthors: readonly { name: string }[];
}): string {
  const names = [r.author.name, ...r.coAuthors.map((c) => c.name)];
  return names.length === 1
    ? names[0]!
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Sends for review, starts versions, withdraws and invites: the lead author, or content staff. */
export function useLeads(mode: StudioMode, r: Resource): boolean {
  const { session } = useSession();
  return mode === 'staff' || r.author.id === session?.user.id;
}

/** Who works on a resource: its lead author and co-authors, inviting and leaving, and who changed what. */
export function TeamCard({
  mode,
  resource: r,
  onSaved,
}: {
  mode: StudioMode;
  resource: Resource;
  onSaved: (r: Resource | undefined) => void;
}) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const leads = useLeads(mode, r);
  const me = session?.user.id;
  const [leaving, setLeaving] = useState<{ id: string; name: string } | null>(null);
  const self = leaving?.id === me;

  async function remove(person: { id: string; name: string }) {
    try {
      await api.fetch.DELETE(studioPath(mode, '/api/v1/admin/resources/{id}/co-authors/{userId}'), {
        params: { path: { id: r.id, userId: person.id } },
      });
    } catch (e) {
      toast.error(userMessage(e));
      throw e;
    }
    if (person.id === me && !leads) {
      // They can no longer open it, so leave the page rather than refetch it.
      toast.success(`You left “${r.title}”.`);
      await queryClient.invalidateQueries({
        queryKey: ['get', studioPath(mode, '/api/v1/admin/resources')],
      });
      router.replace(studioHref(mode));
      return;
    }
    onSaved({ ...r, coAuthors: r.coAuthors.filter((c) => c.id !== person.id) });
    toast.success(`${person.name} is no longer a co-author.`);
  }

  return (
    <Card>
      <CardHeader
        title="Authors"
        description="Co-authors edit the draft and join the review conversation. The lead author sends it for review."
      />
      <CardBody className="flex flex-col gap-5">
        <ul aria-label="Authors" className="flex flex-col gap-3">
          <li className="flex flex-wrap items-center gap-2">
            <span className="text-body text-ink font-semibold">{r.author.name}</span>
            <Badge tone="brand">Lead author</Badge>
          </li>
          {r.coAuthors.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-body text-ink font-semibold">{c.name}</span>
                <span className="text-body-s text-ink-2">Since {formatDate(c.addedAt)}</span>
              </span>
              {leads || c.id === me ? (
                <Button
                  size="sm"
                  variant="tertiary"
                  onClick={() => setLeaving(c)}
                  aria-label={c.id === me ? undefined : `Remove ${c.name}`}
                >
                  {c.id === me ? 'Leave' : 'Remove'}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {leads && r.status !== 'Archived' ? (
          r.coAuthors.length >= MAX_CO_AUTHORS ? (
            <p className="text-body-s text-ink-2">
              It has {MAX_CO_AUTHORS} co-authors, the most a resource can have.
            </p>
          ) : (
            <Invite mode={mode} id={r.id} onSaved={onSaved} />
          )
        ) : null}
        <History mode={mode} id={r.id} />
        <ConfirmDialog
          open={leaving !== null}
          onOpenChange={(open) => !open && setLeaving(null)}
          title={self ? `Leave “${r.title}”?` : `Remove ${leaving?.name ?? 'this co-author'}?`}
          description={
            self
              ? 'You can no longer open or edit it. What you did stays in its history.'
              : 'They can no longer open or edit it. What they did stays in its history.'
          }
          confirmLabel={self ? 'Leave' : 'Remove'}
          tone="destructive"
          onConfirm={() => remove(leaving!)}
        />
      </CardBody>
    </Card>
  );
}

function Invite({
  mode,
  id,
  onSaved,
}: {
  mode: StudioMode;
  id: string;
  onSaved: (r: Resource | undefined) => void;
}) {
  const api = useApi();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.POST(
        studioPath(mode, '/api/v1/admin/resources/{id}/co-authors'),
        { params: { path: { id } }, body: { email: email.trim() } }
      );
      onSaved(data);
      setEmail('');
      toast.success('Co-author added. They are being told.');
    } catch (e) {
      setError((isApiError(e) ? e.fieldErrors.email?.[0] : undefined) ?? userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => void invite(e)} noValidate>
      <Field
        label="Add a co-author"
        hint="The email address a Phronesis teacher signs in with."
        error={error ?? undefined}
        className="max-w-md"
      >
        <Input
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <div>
        <Button type="submit" variant="secondary" loading={busy} disabled={!email.trim()}>
          Add co-author
        </Button>
      </div>
    </form>
  );
}

function History({ mode, id }: { mode: StudioMode; id: string }) {
  const api = useApi();
  const [all, setAll] = useState(false);
  const history = api.query.useQuery(
    'get',
    studioPath(mode, '/api/v1/admin/resources/{id}/contributions'),
    { params: { path: { id } } }
  );

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-body text-ink font-semibold">Who changed what</h3>
      {history.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : history.isError ? (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      ) : history.data.length === 0 ? (
        <p className="text-body-s text-ink-2">No changes recorded yet.</p>
      ) : (
        <>
          <ol aria-label="Who changed what" className="flex flex-col gap-2">
            {(all ? history.data : history.data.slice(0, RECENT)).map((c, i) => (
              <li key={`${c.at}-${i}`} className="text-body-s text-ink-2">
                <span className="text-ink font-semibold">{c.person.name}</span>{' '}
                {ACTIONS[c.action] ?? 'made a change'} · version {Number(c.version)} ·{' '}
                {formatDateTime(c.at)}
              </li>
            ))}
          </ol>
          {!all && history.data.length > RECENT ? (
            <div>
              <Button size="sm" variant="tertiary" onClick={() => setAll(true)}>
                {`Show all ${history.data.length} changes`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
