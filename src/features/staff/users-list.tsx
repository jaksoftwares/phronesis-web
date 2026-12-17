'use client';

import { Search } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/navigation';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import { roleName } from '@/lib/roles';
import { ACCOUNT_STATUS_LABELS, AccountStatusPill, type AccountStatus } from './staff-labels';

type UserRow = components['schemas']['UserListItem'];

const STATUS_OPTIONS = [
  { value: 'any', label: 'Any status' },
  ...(Object.keys(ACCOUNT_STATUS_LABELS) as AccountStatus[]).map((s) => ({
    value: s,
    label: ACCOUNT_STATUS_LABELS[s],
  })),
];

const KIND_OPTIONS = [
  { value: 'any', label: 'Everyone' },
  { value: 'staff', label: 'Staff' },
  { value: 'members', label: 'Learners, guardians and teachers' },
];

const columns: readonly Column<UserRow>[] = [
  {
    key: 'name',
    header: 'Name',
    cell: (u) => (
      <div className="flex flex-col">
        <NextLink
          href={`/staff/users/${u.id}`}
          className="text-crimson font-semibold hover:underline"
        >
          {u.displayName}
        </NextLink>
        <span className="text-body-s text-ink-3 break-all">{u.email}</span>
      </div>
    ),
  },
  { key: 'status', header: 'Status', cell: (u) => <AccountStatusPill status={u.status} /> },
  {
    key: 'roles',
    header: 'Roles',
    cell: (u) =>
      u.roles.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {u.roles.map((r) => (
            <li key={r}>
              <Badge>{roleName(r)}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-ink-3">None</span>
      ),
  },
  {
    key: 'lastSignIn',
    header: 'Last signed in',
    cell: (u) =>
      u.lastSignInAt ? formatDate(u.lastSignInAt) : <span className="text-ink-3">Never</span>,
  },
];

/** Staff Console → Users: find anyone by name or email. */
export function UsersList() {
  const api = useApi();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('any');
  const [kind, setKind] = useState('any');
  const [page, setPage] = useState(1);

  const users = api.query.useQuery('get', '/api/v1/admin/users', {
    params: {
      query: {
        search: search || undefined,
        status: status === 'any' ? undefined : (status as AccountStatus),
        staff: kind === 'any' ? undefined : kind === 'staff',
        page,
        size: 20,
      },
    },
  });
  const pagination = users.data?.meta.pagination;

  return (
    <>
      <PageHeader
        title="Users"
        description="Everyone with a Phronesis account. Open someone to see their details and act."
      />
      <form
        role="search"
        className="mb-5 grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
          setPage(1);
        }}
      >
        <Field label="Name or email address">
          <Input
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field label="Status">
          <Select
            options={STATUS_OPTIONS}
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          />
        </Field>
        <Field label="Show">
          <Select
            options={KIND_OPTIONS}
            value={kind}
            onValueChange={(v) => {
              setKind(v);
              setPage(1);
            }}
          />
        </Field>
        <Button type="submit" variant="secondary" leadingIcon={<Search aria-hidden="true" />}>
          Search
        </Button>
      </form>
      <DataTable
        caption="Users"
        columns={columns}
        rows={users.data?.data}
        rowKey={(u) => u.id}
        loading={users.isPending}
        error={users.isError ? users.error : undefined}
        onRetry={() => void users.refetch()}
        empty={
          <EmptyState title={search ? 'Nobody matches that search' : 'No accounts yet'}>
            {search ? 'Check the spelling, or search by part of the email address.' : null}
          </EmptyState>
        }
        footer={
          pagination ? (
            <Pagination
              page={Number(pagination.page)}
              totalPages={Number(pagination.totalPages)}
              totalItems={Number(pagination.totalItems)}
              onPageChange={setPage}
              itemLabel="people"
            />
          ) : null
        }
      />
    </>
  );
}
