'use client';

import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Switch } from '@/components/ui/choice';
import { StatusPill } from '@/components/ui/display';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menu';
import { Pagination } from '@/components/ui/navigation';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { countyName, useReferenceData } from '@/features/people/reference';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import { REVIEW_STATUS } from './review-labels';

type Row = components['schemas']['TeacherApplicationListItem'];
type Stage = NonNullable<components['schemas']['ReviewStage']>;

const STAGES: readonly { value: Stage; label: string; empty: string }[] = [
  { value: 'Waiting', label: 'Waiting', empty: 'No applications are waiting for a reviewer.' },
  { value: 'InReview', label: 'In review', empty: 'No applications are in review.' },
  {
    value: 'ChangesRequested',
    label: 'Changes requested',
    empty: 'No applications are waiting on the applicant.',
  },
  { value: 'Decided', label: 'Decided', empty: 'No applications have been decided yet.' },
];

function ordinal(n: number): string {
  return n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

/** Staff Console → Teacher applications: the review queue. */
export function ApplicationsQueue() {
  const api = useApi();
  const reference = useReferenceData();
  const [stage, setStage] = useState<Stage>('Waiting');
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);
  const list = api.query.useQuery('get', '/api/v1/admin/teacher-applications', {
    params: { query: { stage, mine: mine || undefined, page, size: 20 } },
  });
  const pagination = list.data?.meta.pagination;

  const columns: readonly Column<Row>[] = [
    {
      key: 'applicant',
      header: 'Applicant',
      cell: (r) => (
        <div className="flex flex-col">
          <NextLink
            href={`/staff/teacher-applications/${r.id}`}
            className="text-crimson font-semibold hover:underline"
          >
            {r.applicantName}
          </NextLink>
          <span className="text-body-s text-ink-3 break-all">{r.applicantEmail}</span>
        </div>
      ),
    },
    { key: 'county', header: 'County', cell: (r) => countyName(reference.data, r.countyCode) },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <StatusPill tone={REVIEW_STATUS[r.status].tone}>{REVIEW_STATUS[r.status].label}</StatusPill>
      ),
    },
    {
      key: 'submitted',
      header: 'Submitted',
      cell: (r) => (
        <div className="flex flex-col">
          <span>{r.submittedAt ? formatDate(r.submittedAt) : '–'}</span>
          {Number(r.submissions) > 1 ? (
            <span className="text-body-s text-ink-3">
              {ordinal(Number(r.submissions))} submission
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'reviewer',
      header: 'Reviewer',
      cell: (r) =>
        r.assignedToYou ? (
          <span className="font-semibold">You</span>
        ) : (
          (r.reviewerName ?? <span className="text-ink-3">Not assigned</span>)
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Teacher applications"
        description="Check each applicant's details and documents, interview where needed, and decide. Every action is recorded."
      />
      <Tabs
        value={stage}
        onValueChange={(v) => {
          setStage(v as Stage);
          setPage(1);
        }}
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <TabsList aria-label="Applications by stage">
            {STAGES.map((s) => (
              <TabsTrigger key={s.value} value={s.value}>
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <Switch
            label="Only mine"
            checked={mine}
            onCheckedChange={(checked) => {
              setMine(checked);
              setPage(1);
            }}
          />
        </div>
        {/* One panel per tab, so every tab names a real panel; only the active one holds the table. */}
        {STAGES.map((s) => (
          <TabsContent key={s.value} value={s.value} forceMount hidden={s.value !== stage}>
            {s.value === stage ? (
              <DataTable
                caption={`Teacher applications: ${STAGES.find((s) => s.value === stage)!.label}`}
                captionHidden
                columns={columns}
                rows={list.data?.data}
                rowKey={(r) => r.id}
                loading={list.isPending}
                error={list.isError ? list.error : undefined}
                onRetry={() => void list.refetch()}
                empty={
                  <EmptyState title="Nothing here">
                    {mine
                      ? 'None assigned to you at this stage.'
                      : STAGES.find((s) => s.value === stage)!.empty}
                  </EmptyState>
                }
                footer={
                  pagination ? (
                    <Pagination
                      page={Number(pagination.page)}
                      totalPages={Number(pagination.totalPages)}
                      totalItems={Number(pagination.totalItems)}
                      onPageChange={setPage}
                      itemLabel="applications"
                    />
                  ) : null
                }
              />
            ) : null}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
