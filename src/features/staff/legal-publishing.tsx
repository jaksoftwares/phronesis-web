'use client';

import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menu';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import {
  LEGAL_DOCUMENTS,
  LEGAL_KINDS,
  legalHref,
  type LegalKind,
} from '@/features/legal/documents';
import { LegalText } from '@/features/legal/legal-text';
import { isApiError } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';

type Version = components['schemas']['LegalDocumentSummary'];
type Current = components['schemas']['LegalDocumentResponse'];

/** What publishing means for the people who read or accept the document. */
const COPY = {
  everyone: {
    update: 'Everyone will be asked to read and accept the new version on their next visit.',
    first: 'Once both the terms of use and the privacy notice are published, sign-up can open.',
    changeHint:
      'Shown to everyone when they are asked to accept, e.g. “Clearer rules on sharing accounts in section 4.”',
    confirm: 'Everyone will be asked to accept this version on their next visit',
  },
  teachers: {
    update: 'Approved teachers accept the new version during onboarding.',
    first: 'Approved teachers accept it during onboarding.',
    changeHint: 'Kept with the list of published versions.',
    confirm: 'Approved teachers accept this version during onboarding',
  },
  readers: {
    update:
      'The new version replaces it on the website straight away. No one is asked to accept it.',
    first: 'It appears on the website straight away, with a link at the foot of every page.',
    changeHint: 'Kept with the list of published versions.',
    confirm: 'It appears on the website straight away',
  },
};

const copyFor = (kind: LegalKind) => COPY[LEGAL_DOCUMENTS[kind].acceptedBy ?? 'readers'];

type Errors = Partial<Record<'title' | 'body' | 'changeSummary', string>>;

/** Staff Console → publish new versions of the legal documents. Versions never change once published. */
export function LegalPublishing() {
  const api = useApi();
  const versions = api.query.useQuery('get', '/api/v1/admin/legal-documents');

  const columns: readonly Column<Version>[] = [
    {
      key: 'document',
      header: 'Document',
      cell: (v) => (
        <div className="flex flex-col">
          <span className="font-semibold">{v.title}</span>
          <span className="text-body-s text-ink-3">
            {LEGAL_DOCUMENTS[v.kind].label}, version {v.version}
          </span>
        </div>
      ),
    },
    { key: 'published', header: 'Published', cell: (v) => formatDate(v.publishedAt) },
    {
      key: 'summary',
      header: 'What changed',
      cell: (v) => v.changeSummary ?? <span className="text-ink-3">First version</span>,
    },
    {
      key: 'read',
      header: <span className="sr-only">Read</span>,
      align: 'end',
      cell: (v) => (
        <NextLink
          href={legalHref(v.kind, v.version)}
          aria-label={`Read ${LEGAL_DOCUMENTS[v.kind].label} version ${v.version}`}
          className="text-crimson font-semibold hover:underline"
        >
          Read
        </NextLink>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Legal documents"
        description="The terms of use and privacy notice everyone accepts, the teacher agreement, and the policies published on the website."
      />
      <div className="flex flex-col gap-10">
        <PublishForm onPublished={() => void versions.refetch()} />
        <section aria-labelledby="versions-heading" className="flex flex-col gap-3">
          <h2 id="versions-heading" className="font-heading text-h3 text-ink font-semibold">
            Published versions
          </h2>
          <DataTable
            caption="Published versions"
            columns={columns}
            rows={versions.data}
            rowKey={(v) => `${v.kind}-${v.version}`}
            loading={versions.isPending}
            error={versions.isError ? versions.error : undefined}
            onRetry={() => void versions.refetch()}
            empty={
              <EmptyState title="Nothing published yet">
                Sign-up stays closed until both the terms of use and the privacy notice are
                published.
              </EmptyState>
            }
          />
        </section>
      </div>
    </>
  );
}

function PublishForm({ onPublished }: { onPublished: () => void }) {
  const api = useApi();
  const [kind, setKind] = useState<LegalKind>('Terms');
  const current = api.query.useQuery(
    'get',
    '/api/v1/legal/{kind}',
    { params: { path: { kind: LEGAL_DOCUMENTS[kind].slug } } },
    { retry: false }
  );
  const nextVersion = current.data ? Number(current.data.version) + 1 : 1;

  return (
    <Card>
      <CardHeader
        title="Publish a new version"
        description="Write in plain text with simple formatting: ## for a heading, - for a list item, a blank line between paragraphs."
      />
      <CardBody className="flex flex-col gap-5">
        <Field label="Document" className="max-w-sm">
          <Select
            options={LEGAL_KINDS.map((k) => ({
              value: k,
              label: LEGAL_DOCUMENTS[k].label,
            }))}
            value={kind}
            onValueChange={(v) => setKind(v as LegalKind)}
          />
        </Field>
        {current.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <>
            {current.data ? (
              <Alert tone="info" title={`This will be version ${nextVersion}`}>
                Version {current.data.version} was published {formatDate(current.data.publishedAt)}.{' '}
                {copyFor(kind).update}
              </Alert>
            ) : (
              <Alert tone="info" title="This will be the first version">
                {copyFor(kind).first}
              </Alert>
            )}
            <Editor
              key={`${kind}-${nextVersion}`}
              kind={kind}
              current={current.data ?? null}
              onPublished={() => {
                onPublished();
                void current.refetch();
              }}
            />
          </>
        )}
      </CardBody>
    </Card>
  );
}

/** Starts from the current text, so a change is an edit rather than a rewrite. */
function Editor({
  kind,
  current,
  onPublished,
}: {
  kind: LegalKind;
  current: Current | null;
  onPublished: () => void;
}) {
  const api = useApi();
  const hasCurrent = current !== null;
  const nextVersion = current ? Number(current.version) + 1 : 1;
  const [title, setTitle] = useState(current?.title ?? LEGAL_DOCUMENTS[kind].label);
  const [body, setBody] = useState(current?.body ?? '');
  const [changeSummary, setChangeSummary] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [confirming, setConfirming] = useState(false);

  function check(): boolean {
    const found: Errors = {};
    if (!title.trim()) found.title = 'Enter a title.';
    if (!body.trim()) found.body = 'Enter the full text of the document.';
    if (hasCurrent && !changeSummary.trim())
      found.changeSummary = 'Say what changed since the last version.';
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  async function publish() {
    try {
      await api.fetch.POST('/api/v1/admin/legal-documents', {
        body: { kind, title: title.trim(), body, changeSummary: changeSummary.trim() || null },
      });
      toast.success(`${LEGAL_DOCUMENTS[kind].label} version ${nextVersion} published`);
      onPublished();
    } catch (e) {
      if (isApiError(e)) {
        setErrors({
          title: e.fieldErrors.title?.[0],
          body: e.fieldErrors.body?.[0],
          changeSummary: e.fieldErrors.changeSummary?.[0],
        });
        toast.error(
          'Nothing was published',
          Object.keys(e.fieldErrors).length > 0 ? 'Check the form.' : e.message
        );
      } else {
        toast.error('Nothing was published', 'Please try again.');
      }
      throw e;
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Field label="Title" error={errors.title} required className="max-w-xl">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
      </Field>
      <Tabs defaultValue="write">
        <TabsList aria-label="Write or preview">
          <TabsTrigger value="write">Write</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <TabsContent value="write" className="pt-4">
          <Field label="Text" error={errors.body} required>
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={18}
              className="font-mono"
            />
          </Field>
        </TabsContent>
        <TabsContent value="preview" className="pt-4">
          <div className="border-line bg-paper rounded-md border p-6">
            {body.trim() ? (
              <LegalText markdown={body} />
            ) : (
              <p className="text-ink-3">Nothing written yet.</p>
            )}
          </div>
        </TabsContent>
      </Tabs>
      {hasCurrent ? (
        <Field
          label="What changed"
          hint={copyFor(kind).changeHint}
          error={errors.changeSummary}
          required
        >
          <Textarea
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            rows={3}
            maxLength={1000}
          />
        </Field>
      ) : null}
      <div>
        <Button onClick={() => check() && setConfirming(true)}>
          Publish version {nextVersion}
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Publish ${LEGAL_DOCUMENTS[kind].label} version ${nextVersion}?`}
        description={`Published versions can't be changed or withdrawn. ${copyFor(kind).confirm}, and the publication is recorded in the audit log.`}
        confirmLabel="Publish"
        onConfirm={publish}
      />
    </div>
  );
}
