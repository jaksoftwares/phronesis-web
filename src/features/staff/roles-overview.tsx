'use client';

import { ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { ErrorState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { roleName } from '@/lib/roles';

type Permission = components['schemas']['PermissionResponse'];

/**
 * Staff Console → roles and what each allows. Read-only: roles are defined in code and reviewed with each
 * change (the permission matrix), and people's roles are changed on their page under Users.
 */
export function RolesOverview() {
  const api = useApi();
  const roles = api.query.useQuery('get', '/api/v1/admin/roles');
  const permissions = api.query.useQuery('get', '/api/v1/admin/permissions');

  const columns: readonly Column<Permission>[] = [
    {
      key: 'permission',
      header: 'Permission',
      cell: (p) => (
        <div className="flex flex-col">
          <span className="text-ink">{p.description}</span>
          <code className="text-body-s text-ink-3">{p.code}</code>
        </div>
      ),
    },
    {
      key: 'roles',
      header: 'Given by',
      cell: (p) => (
        <ul className="flex flex-wrap gap-1.5">
          {p.roles.map((r) => (
            <li key={r}>
              <Badge>{roleName(r)}</Badge>
            </li>
          ))}
        </ul>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Roles and permissions"
        description="What each role allows. To give someone a role, open them under Users."
      />
      <div className="flex flex-col gap-10">
        <section aria-labelledby="roles-heading" className="flex flex-col gap-3">
          <h2 id="roles-heading" className="font-heading text-h3 text-ink font-semibold">
            Roles
          </h2>
          {roles.isPending ? (
            <Skeleton className="h-48 w-full" />
          ) : roles.isError ? (
            <ErrorState error={roles.error} onRetry={() => void roles.refetch()} />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2" aria-label="Roles">
              {roles.data.map((role) => (
                <li key={role.key}>
                  <Card className="h-full">
                    <CardHeader title={role.name} description={role.description} />
                    <CardBody className="flex flex-col gap-2">
                      <p className="text-body-s text-ink-2">
                        {Number(role.holders) === 1 ? '1 person' : `${role.holders} people`}
                        {role.maxHolders ? ` (at most ${role.maxHolders})` : null}
                        {' · '}
                        {role.permissions.length === 1
                          ? '1 permission'
                          : `${role.permissions.length} permissions`}
                      </p>
                      {role.requiresMfa ? (
                        <p className="text-body-s text-ink-3 flex items-center gap-1.5">
                          <ShieldCheck className="size-4" aria-hidden="true" />
                          Needs two-step verification
                        </p>
                      ) : null}
                    </CardBody>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="permissions-heading" className="flex flex-col gap-3">
          <h2 id="permissions-heading" className="font-heading text-h3 text-ink font-semibold">
            Permissions
          </h2>
          <DataTable
            caption="Permissions"
            columns={columns}
            rows={permissions.data}
            rowKey={(p) => p.code}
            loading={permissions.isPending}
            error={permissions.isError ? permissions.error : undefined}
            onRetry={() => void permissions.refetch()}
          />
        </section>
      </div>
    </>
  );
}
