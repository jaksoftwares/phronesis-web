'use client';

import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Card, CardBody, CardHeader } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';

type Department = components['schemas']['DepartmentItem'];

const MAX_NAME = 80;

function nameError(error: unknown): string {
  return isApiError(error) ? (error.fieldErrors.name?.[0] ?? error.message) : userMessage(error);
}

/** Staff Console → departments staff belong to. */
export function Departments() {
  const api = useApi();
  const departments = api.query.useQuery('get', '/api/v1/admin/departments');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<Department | null>(null);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a department name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.fetch.POST('/api/v1/admin/departments', { body: { name: name.trim() } });
      toast.success(`${name.trim()} added`);
      setName('');
      void departments.refetch();
    } catch (e) {
      setError(nameError(e));
    } finally {
      setBusy(false);
    }
  }

  const columns: readonly Column<Department>[] = [
    {
      key: 'name',
      header: 'Department',
      cell: (d) => <span className="font-semibold">{d.name}</span>,
    },
    {
      key: 'staff',
      header: 'Staff',
      cell: (d) => (Number(d.staffCount) === 1 ? '1 person' : `${d.staffCount} people`),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'end',
      cell: (d) => (
        <Button
          variant="tertiary"
          size="sm"
          aria-label={`Rename ${d.name}`}
          onClick={() => setRenaming(d)}
        >
          Rename
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Departments"
        description="Teams staff belong to. Set a person's department under Staff and invitations."
      />
      <div className="flex max-w-3xl flex-col gap-6">
        <Card>
          <CardHeader title="Add a department" />
          <CardBody>
            <form onSubmit={add} noValidate className="flex flex-wrap items-start gap-3">
              <Field label="Name" error={error} className="min-w-64 flex-1">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={MAX_NAME}
                />
              </Field>
              <Button type="submit" variant="secondary" loading={busy} className="mt-7">
                Add department
              </Button>
            </form>
          </CardBody>
        </Card>
        <DataTable
          caption="Departments"
          columns={columns}
          rows={departments.data}
          rowKey={(d) => d.id}
          loading={departments.isPending}
          error={departments.isError ? departments.error : undefined}
          onRetry={() => void departments.refetch()}
          empty={
            <EmptyState title="No departments yet">
              Add one above, such as Finance or Academic.
            </EmptyState>
          }
        />
      </div>
      {renaming ? (
        <RenameDialog
          department={renaming}
          onClose={() => setRenaming(null)}
          onSaved={() => {
            setRenaming(null);
            void departments.refetch();
          }}
        />
      ) : null}
    </>
  );
}

function RenameDialog({
  department,
  onClose,
  onSaved,
}: {
  department: Department;
  onClose: () => void;
  onSaved: () => void;
}) {
  const api = useApi();
  const [name, setName] = useState(department.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.fetch.PATCH('/api/v1/admin/departments/{id}', {
        params: { path: { id: department.id } },
        body: { name: name.trim() },
      });
      toast.success('Department renamed');
      onSaved();
    } catch (e) {
      setError(nameError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        size="sm"
        title={`Rename ${department.name}`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void save()}>
              Save
            </Button>
          </>
        }
      >
        <Field label="Name" error={error} required>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
