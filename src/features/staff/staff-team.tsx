'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert, Badge } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { DataTable, type Column } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { applyServerErrors } from '@/lib/api/forms';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDate } from '@/lib/format';
import { roleName, STAFF_ROLES } from '@/lib/roles';
import { useSession } from '@/lib/session/session-provider';
import { AccountStatusPill, InvitationStatusPill } from './staff-labels';

type StaffMember = components['schemas']['StaffMemberItem'];
type Invitation = components['schemas']['InvitationItem'];
type Department = components['schemas']['DepartmentItem'];

const NO_DEPARTMENT = 'none';

function RoleList({ roles }: { roles: readonly string[] }) {
  return roles.length > 0 ? (
    <ul className="flex flex-wrap gap-1.5">
      {roles.map((r) => (
        <li key={r}>
          <Badge>{roleName(r)}</Badge>
        </li>
      ))}
    </ul>
  ) : (
    <span className="text-ink-3">None</span>
  );
}

function departmentOptions(departments: readonly Department[] | undefined) {
  return [
    { value: NO_DEPARTMENT, label: 'No department' },
    ...(departments ?? []).map((d) => ({ value: d.id, label: d.name })),
  ];
}

/** Staff Console → staff members, their profiles, and invitations not yet accepted. */
export function StaffTeam() {
  const api = useApi();
  const staff = api.query.useQuery('get', '/api/v1/admin/staff');
  const invitations = api.query.useQuery('get', '/api/v1/admin/staff/invitations');
  const departments = api.query.useQuery('get', '/api/v1/admin/departments');
  const [editing, setEditing] = useState<StaffMember | null>(null);

  const staffColumns: readonly Column<StaffMember>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (m) => (
        <div className="flex flex-col">
          <NextLink
            href={`/staff/users/${m.userId}`}
            className="text-crimson font-semibold hover:underline"
          >
            {m.displayName}
          </NextLink>
          <span className="text-body-s text-ink-3 break-all">{m.email}</span>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department and job title',
      cell: (m) => (
        <div className="flex flex-col">
          <span>{m.departmentName ?? <span className="text-ink-3">No department</span>}</span>
          {m.jobTitle ? <span className="text-body-s text-ink-3">{m.jobTitle}</span> : null}
        </div>
      ),
    },
    { key: 'roles', header: 'Roles', cell: (m) => <RoleList roles={m.roles} /> },
    {
      key: 'status',
      header: 'Status',
      cell: (m) => (
        <div className="flex flex-col items-start gap-1">
          <AccountStatusPill status={m.status} />
          {m.twoStepEnabled ? null : (
            <span className="text-body-s text-ink-3">Two-step not set up yet</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'end',
      cell: (m) => (
        <Button
          variant="tertiary"
          size="sm"
          aria-label={`Edit ${m.displayName}'s details`}
          onClick={() => setEditing(m)}
        >
          Edit
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Staff and invitations"
        description="Invited staff choose their own password and set up two-step verification when they first sign in."
        actions={
          <InviteButton
            departments={departments.data}
            onInvited={() => void invitations.refetch()}
          />
        }
      />
      <div className="flex flex-col gap-10">
        <section aria-labelledby="staff-heading" className="flex flex-col gap-3">
          <h2 id="staff-heading" className="font-heading text-h3 text-ink font-semibold">
            Staff
          </h2>
          <DataTable
            caption="Staff"
            columns={staffColumns}
            rows={staff.data}
            rowKey={(m) => m.userId}
            loading={staff.isPending}
            error={staff.isError ? staff.error : undefined}
            onRetry={() => void staff.refetch()}
            empty={
              <EmptyState title="No staff yet">
                Invite your first colleague with Invite staff.
              </EmptyState>
            }
          />
        </section>
        <section aria-labelledby="invitations-heading" className="flex flex-col gap-3">
          <h2 id="invitations-heading" className="font-heading text-h3 text-ink font-semibold">
            Invitations not yet accepted
          </h2>
          <Invitations
            rows={invitations.data}
            loading={invitations.isPending}
            error={invitations.isError ? invitations.error : undefined}
            onChanged={() => void invitations.refetch()}
          />
        </section>
      </div>
      {editing ? (
        <EditStaffDialog
          member={editing}
          departments={departments.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void staff.refetch();
          }}
        />
      ) : null}
    </>
  );
}

function Invitations({
  rows,
  loading,
  error,
  onChanged,
}: {
  rows: Invitation[] | undefined;
  loading: boolean;
  error: unknown;
  onChanged: () => void;
}) {
  const api = useApi();
  const [busy, setBusy] = useState<string | null>(null);

  async function act(invitation: Invitation, action: 'resend' | 'revoke') {
    setBusy(`${invitation.id}-${action}`);
    try {
      await api.fetch.POST(`/api/v1/admin/staff/invitations/{id}/${action}`, {
        params: { path: { id: invitation.id } },
      });
      toast.success(
        action === 'resend'
          ? `A new link was sent to ${invitation.email}`
          : `The invitation to ${invitation.email} was withdrawn`
      );
      onChanged();
    } catch (e) {
      toast.error(
        action === 'resend' ? "The invitation wasn't sent" : "The invitation wasn't withdrawn",
        userMessage(e)
      );
    } finally {
      setBusy(null);
    }
  }

  const columns: readonly Column<Invitation>[] = [
    {
      key: 'who',
      header: 'Invited',
      cell: (i) => (
        <div className="flex flex-col">
          <span className="font-semibold">{i.displayName}</span>
          <span className="text-body-s text-ink-3 break-all">{i.email}</span>
        </div>
      ),
    },
    { key: 'roles', header: 'Roles', cell: (i) => <RoleList roles={i.roles} /> },
    {
      key: 'status',
      header: 'Status',
      cell: (i) => (
        <div className="flex flex-col items-start gap-1">
          <InvitationStatusPill status={i.status} />
          <span className="text-body-s text-ink-3">
            {i.status === 'Pending'
              ? `Link works until ${formatDate(i.expiresAt)}`
              : `Sent by ${i.invitedBy}`}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'end',
      cell: (i) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="tertiary"
            size="sm"
            aria-label={`Send again: invitation to ${i.email}`}
            loading={busy === `${i.id}-resend`}
            onClick={() => void act(i, 'resend')}
          >
            Send again
          </Button>
          {i.status === 'Revoked' ? null : (
            <Button
              variant="tertiary"
              size="sm"
              aria-label={`Withdraw the invitation to ${i.email}`}
              loading={busy === `${i.id}-revoke`}
              onClick={() => void act(i, 'revoke')}
            >
              Withdraw
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <DataTable
      caption="Invitations not yet accepted"
      columns={columns}
      rows={rows}
      rowKey={(i) => i.id}
      loading={loading}
      error={error}
      empty={
        <EmptyState title="No open invitations">
          Accepted invitations appear in the staff list.
        </EmptyState>
      }
    />
  );
}

const inviteSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter their name.')
    .max(100, 'Keep the name to 100 characters.'),
  email: z
    .string()
    .trim()
    .min(1, 'Enter their email address.')
    .email('Enter a valid email address.'),
  departmentId: z.string(),
  jobTitle: z.string().trim().max(100, 'Keep the job title to 100 characters.'),
  roles: z.array(z.string()).min(1, 'Choose at least one role.'),
});

type InviteValues = z.infer<typeof inviteSchema>;

function InviteButton({
  departments,
  onInvited,
}: {
  departments: Department[] | undefined;
  onInvited: () => void;
}) {
  const api = useApi();
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const isSuperAdmin = session?.roles.includes('super_admin') ?? false;
  // Nobody becomes Super Admin by invitation; only Super Admins may invite Admins.
  const offered = STAFF_ROLES.filter((r) => r !== 'super_admin' && (r !== 'admin' || isSuperAdmin));
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      displayName: '',
      email: '',
      departmentId: NO_DEPARTMENT,
      jobTitle: '',
      roles: [],
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api.fetch.POST('/api/v1/admin/staff/invitations', {
        body: {
          email: values.email,
          displayName: values.displayName,
          departmentId: values.departmentId === NO_DEPARTMENT ? null : values.departmentId,
          jobTitle: values.jobTitle || null,
          roles: values.roles,
        },
      });
      toast.success(`Invitation sent to ${values.email}`);
      setOpen(false);
      reset();
      onInvited();
    } catch (e) {
      setFormError(
        applyServerErrors(e, setError, [
          'email',
          'displayName',
          'jobTitle',
          'roles',
          'departmentId',
        ])
      );
    }
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && setOpen(next)}>
      <Button leadingIcon={<UserPlus aria-hidden="true" />} onClick={() => setOpen(true)}>
        Invite staff
      </Button>
      <DialogContent
        title="Invite a member of staff"
        description="We email them a link, valid for seven days, to choose their own password."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={isSubmitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" form="invite-form" loading={isSubmitting}>
              Send invitation
            </Button>
          </>
        }
      >
        <form id="invite-form" onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {formError ? (
            <Alert tone="danger" title="The invitation wasn't sent">
              {formError}
            </Alert>
          ) : null}
          <Field label="Name" error={errors.displayName?.message} required>
            <Input autoComplete="off" {...register('displayName')} />
          </Field>
          <Field
            label="Email address"
            hint="Their work address, if they have one."
            error={errors.email?.message}
            required
          >
            <Input type="email" autoComplete="off" {...register('email')} />
          </Field>
          <Field label="Department" error={errors.departmentId?.message}>
            <Controller
              control={control}
              name="departmentId"
              render={({ field }) => (
                <Select
                  options={departmentOptions(departments)}
                  value={field.value}
                  onValueChange={field.onChange}
                />
              )}
            />
          </Field>
          <Field label="Job title" error={errors.jobTitle?.message}>
            <Input autoComplete="off" {...register('jobTitle')} />
          </Field>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-body-s text-ink mb-1 font-semibold">
              Roles <span className="text-danger">*</span>
            </legend>
            <Controller
              control={control}
              name="roles"
              render={({ field }) => (
                <>
                  {offered.map((role) => (
                    <Checkbox
                      key={role}
                      label={roleName(role)}
                      checked={field.value.includes(role)}
                      onCheckedChange={(checked) =>
                        field.onChange(
                          checked === true
                            ? [...field.value, role]
                            : field.value.filter((r) => r !== role)
                        )
                      }
                    />
                  ))}
                </>
              )}
            />
            {errors.roles?.message ? (
              <p className="text-body-s text-danger" role="alert">
                {errors.roles.message}
              </p>
            ) : null}
            <p className="text-body-s text-ink-3">
              {isSuperAdmin
                ? 'To make someone a Super Admin, invite them with another role first.'
                : 'Only a Super Admin can invite an Admin.'}
            </p>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditStaffDialog({
  member,
  departments,
  onClose,
  onSaved,
}: {
  member: StaffMember;
  departments: Department[] | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const api = useApi();
  const [departmentId, setDepartmentId] = useState(member.departmentId ?? NO_DEPARTMENT);
  const [jobTitle, setJobTitle] = useState(member.jobTitle ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.fetch.PATCH('/api/v1/admin/staff/{userId}', {
        params: { path: { userId: member.userId } },
        body: {
          departmentId: departmentId === NO_DEPARTMENT ? null : departmentId,
          jobTitle: jobTitle.trim() || null,
        },
      });
      toast.success(`${member.displayName}'s details saved`);
      onSaved();
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        size="sm"
        title={`Edit ${member.displayName}'s details`}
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
        <div className="flex flex-col gap-5">
          {error ? (
            <Alert tone="danger" title="The details weren't saved">
              {error}
            </Alert>
          ) : null}
          <Field label="Department">
            <Select
              options={departmentOptions(departments)}
              value={departmentId}
              onValueChange={setDepartmentId}
            />
          </Field>
          <Field label="Job title">
            <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={100} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
