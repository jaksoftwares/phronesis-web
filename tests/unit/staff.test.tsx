import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { AcceptInvitation } from '@/features/staff/accept-invitation';
import { StaffTeam } from '@/features/staff/staff-team';
import { UserDetail } from '@/features/staff/user-detail';
import { ApiProvider } from '@/lib/api/provider';
import { landingFor } from '@/lib/navigation';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

let searchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => '/staff',
}));

beforeEach(() => {
  searchParams = new URLSearchParams();
  tokenStore.clear();
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

const session = (roles: string[], permissions: string[]): Session => ({
  user: { id: 'me', displayName: 'Njeri Mwangi', email: 'njeri@phronesis.test' },
  roles,
  permissions,
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
});

const admin = session(
  ['admin'],
  ['roles.assign', 'roles.view', 'staff.manage', 'users.suspend', 'users.view']
);

function withSession(ui: ReactNode, value: Session = admin) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: value }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const person = (overrides: Record<string, unknown> = {}) => ({
  id: 'u1',
  displayName: 'Otieno Ouma',
  email: 'otieno@phronesis.test',
  status: 'Active',
  statusReason: null,
  statusChangedAt: null,
  emailVerifiedAt: '2026-11-20T08:00:00Z',
  lastSignInAt: null,
  roles: ['support_agent'],
  staff: {
    departmentId: null,
    departmentName: 'Finance',
    jobTitle: 'Payments officer',
    joinedAt: '2026-11-20T08:00:00Z',
  },
  twoStepEnabled: true,
  activeSessions: 1,
  actions: {
    canSuspend: true,
    canReactivate: false,
    canResetTwoStep: false,
    rolesCanGrant: ['finance_admin', 'content_manager'],
    rolesCanRemove: ['support_agent'],
  },
  ...overrides,
});

describe('landing after sign-in', () => {
  it('opens the Staff Console only for staff who have a page there', () => {
    expect(landingFor(admin)).toBe('/staff');
    expect(landingFor(session(['finance_admin'], []))).toBe('/account');
  });
});

describe('a person in the Staff Console', () => {
  it('offers only the actions the API allows, and asks for a reason to suspend', async () => {
    const calls = fakeApi({
      '/api/v1/admin/users/u1': () => json(200, person()),
      '/api/v1/admin/users/u1/suspend': () => json(204),
    });
    const { container } = withSession(<UserDetail id="u1" />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Otieno Ouma' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suspend account' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reactivate account' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reset two-step verification' })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Take away the Support Agent role' })
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Suspend account' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    expect(await within(dialog).findByText(/Give a reason/)).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/suspend'))).toBe(false);

    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Left the company');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/suspend'))?.body).toEqual({
        reason: 'Left the company',
      })
    );
  });

  it("shows the API's reason when separation of duties refuses", async () => {
    fakeApi({
      '/api/v1/admin/users/u1': () => json(200, person()),
      '/api/v1/admin/users/u1/roles/support_agent': () =>
        problem(
          403,
          'staff.super_admin_only',
          'Only a Super Admin can do this to a Super Admin’s or Admin’s account.'
        ),
    });
    withSession(<UserDetail id="u1" />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Take away the Support Agent role' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Take it away' }));

    expect(await screen.findByText(/Only a Super Admin can do this/)).toBeInTheDocument();
  });
});

describe('inviting staff', () => {
  const routes = (calls: { body?: unknown }[] = []) => ({
    '/api/v1/admin/staff': () => json(200, []),
    '/api/v1/admin/staff/invitations': ({ method, body }: { method: string; body: unknown }) => {
      if (method === 'POST') {
        calls.push({ body });
        return json(201, { id: 'i1' });
      }
      return json(200, []);
    },
    '/api/v1/admin/departments': () => json(200, [{ id: 'd1', name: 'Finance', staffCount: 0 }]),
  });

  it('never offers Super Admin, and offers Admin only to Super Admins', async () => {
    fakeApi(routes());
    withSession(<StaffTeam />);

    await userEvent.click(await screen.findByRole('button', { name: 'Invite staff' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('checkbox', { name: 'Super Admin' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('checkbox', { name: 'Admin' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Finance Admin' })).toBeInTheDocument();
  });

  it('sends the invitation with the chosen roles', async () => {
    const sent: { body?: unknown }[] = [];
    fakeApi(routes(sent));
    const { container } = withSession(
      <StaffTeam />,
      session(['super_admin'], [...admin.permissions])
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Invite staff' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send invitation' }));
    expect(await within(dialog).findByText('Choose at least one role.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'Otieno Ouma');
    await userEvent.type(within(dialog).getByLabelText(/Email address/), 'otieno@phronesis.test');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Admin' }));
    await expectNoA11yViolations(container);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send invitation' }));

    await waitFor(() =>
      expect(sent[0]?.body).toEqual({
        email: 'otieno@phronesis.test',
        displayName: 'Otieno Ouma',
        departmentId: null,
        jobTitle: null,
        roles: ['admin'],
      })
    );
  });
});

describe('accepting an invitation', () => {
  it('shows who it is for, then creates the account with the chosen password', async () => {
    searchParams = new URLSearchParams({ token: 'tok' });
    tokenStore.clear();
    const calls = fakeApi({
      '/api/v1/auth/invitation': () =>
        json(200, {
          email: 'otieno@phronesis.test',
          displayName: 'Otieno Ouma',
          roles: ['Finance Admin'],
          expiresAt: '2026-11-28T08:00:00Z',
        }),
      '/api/v1/auth/invitation/accept': () => json(200, { email: 'otieno@phronesis.test' }),
    });
    const { container } = withSession(<AcceptInvitation />);

    expect(await screen.findByText(/You're joining Phronesis Homeschool as/)).toHaveTextContent(
      'Finance Admin'
    );
    await expectNoA11yViolations(container);
    await userEvent.type(screen.getByLabelText(/^Password/), 'a long staff sentence');
    await userEvent.type(screen.getByLabelText(/Type it again/), 'a long staff sentence');
    await userEvent.click(screen.getByRole('button', { name: 'Accept and create my account' }));

    expect(await screen.findByText(/Welcome to the team/)).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/auth/invitation/accept')?.body).toEqual({
      token: 'tok',
      password: 'a long staff sentence',
    });
  });

  it('explains a used or withdrawn link', async () => {
    searchParams = new URLSearchParams({ token: 'old' });
    fakeApi({
      '/api/v1/auth/invitation': () => problem(422, 'staff.invitation_link_invalid', 'Expired.'),
    });
    withSession(<AcceptInvitation />);

    expect(await screen.findByText("This invitation can't be used")).toBeInTheDocument();
  });
});
