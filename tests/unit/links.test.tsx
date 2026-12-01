import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { FamilyHome } from '@/features/people/family-home';
import { MyGuardians } from '@/features/people/my-guardians';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/family',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const session = (roles: string[]): Session => ({
  user: { id: 'me', displayName: 'Kamau Mwangi', email: 'kamau@example.co.ke' },
  roles,
  permissions: [],
  surfaces: ['family', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
});

function withSession(ui: ReactNode, roles = ['guardian']) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: session(roles) }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const visibility = { progress: true, attendance: true, payments: true };

describe('Family portal', () => {
  it('lists linked learners and open invitations', async () => {
    fakeApi({
      '/api/v1/me/linked-learners': () =>
        json(200, [
          {
            linkId: 'l1',
            status: 'Active',
            invitedEmail: null,
            expiresAt: null,
            learnerId: 'x',
            name: 'Wanjiku Mwangi',
            admissionNumber: 'PH26-000001',
            grade: 8,
            isMinor: true,
            relationship: 'Father',
            isPrimaryPayer: true,
            visibility,
          },
          {
            linkId: 'l2',
            status: 'Invited',
            invitedEmail: 'otieno@example.co.ke',
            expiresAt: '2026-12-08T09:00:00Z',
            learnerId: null,
            name: null,
            admissionNumber: null,
            grade: null,
            isMinor: null,
            relationship: 'Father',
            isPrimaryPayer: false,
            visibility,
          },
        ]),
    });
    const { container } = withSession(<FamilyHome />);

    const cards = within(await screen.findByRole('list', { name: 'Linked learners' })).getAllByRole(
      'listitem',
      { name: undefined }
    );
    expect(cards[0]).toHaveTextContent('Wanjiku Mwangi');
    expect(screen.getByText('PH26-000001')).toBeInTheDocument();
    expect(screen.getByText('Main payer')).toBeInTheDocument();
    expect(screen.getByText('Under 18')).toBeInTheDocument();
    expect(screen.getByText('otieno@example.co.ke')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Withdraw the invitation to otieno@example.co.ke' })
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('needs consent and a relationship before inviting a learner', async () => {
    const calls = fakeApi({
      '/api/v1/me/linked-learners': () => json(200, []),
      '/api/v1/me/linked-learners/invitations': () => json(202),
    });
    withSession(<FamilyHome />);

    await userEvent.click(await screen.findByRole('button', { name: 'Link a learner' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/email address/), 'wanjiku@example.co.ke');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send invitation' }));
    expect(within(dialog).getByText('Tick the box to give your consent.')).toBeInTheDocument();
    expect(within(dialog).getByText("Say how you're related to them.")).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/invitations'))).toBe(false);

    await userEvent.click(within(dialog).getByRole('combobox', { name: /You are their/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Mother' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /I consent/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send invitation' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/invitations'))?.body).toEqual({
        email: 'wanjiku@example.co.ke',
        relationship: 'Mother',
        isPrimaryPayer: false,
        consent: true,
      })
    );
  });
});

describe("a learner's parents and guardians", () => {
  const profile = (isMinor: boolean, needsGuardianConsent: boolean) => ({
    id: 'x',
    admissionNumber: 'PH26-000001',
    dateOfBirth: '2012-03-14',
    grade: 8,
    countyCode: 22,
    subjects: ['english'],
    status: 'Active',
    isMinor,
    needsGuardianConsent,
  });
  const linked = {
    linkId: 'l1',
    status: 'Active',
    invitedEmail: null,
    expiresAt: null,
    name: 'Kamau Mwangi',
    email: 'kamau@example.co.ke',
    relationship: 'Father',
    isPrimaryPayer: false,
    visibility,
    consentGivenAt: '2026-11-30T09:00:00Z',
  };

  it('asks a minor without a consenting guardian to invite one', async () => {
    fakeApi({
      '/api/v1/me/learner-profile': () => json(200, profile(true, true)),
      '/api/v1/me/guardians': () => json(200, []),
    });
    const { container } = withSession(<MyGuardians />, ['learner']);

    expect(await screen.findByText('A parent or guardian needs to be linked')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it("keeps a minor's visibility fixed and offers no way to remove a guardian", async () => {
    fakeApi({
      '/api/v1/me/learner-profile': () => json(200, profile(true, false)),
      '/api/v1/me/guardians': () => json(200, [linked]),
    });
    withSession(<MyGuardians />, ['learner']);

    expect(await screen.findByRole('switch', { name: 'Payments' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Remove Kamau Mwangi' })).not.toBeInTheDocument();
  });

  it('lets an adult choose what a guardian sees', async () => {
    const calls = fakeApi({
      '/api/v1/me/learner-profile': () => json(200, profile(false, false)),
      '/api/v1/me/guardians': () => json(200, [linked]),
      '/api/v1/me/guardians/l1/visibility': () => json(204),
    });
    withSession(<MyGuardians />, ['learner']);

    await userEvent.click(await screen.findByRole('switch', { name: 'Payments' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/visibility'))?.body).toEqual({
        progress: true,
        attendance: true,
        payments: false,
      })
    );
    expect(screen.getByRole('button', { name: 'Remove Kamau Mwangi' })).toBeInTheDocument();
  });

  it("shows the API's reason when an invitation isn't sent", async () => {
    fakeApi({
      '/api/v1/me/learner-profile': () => json(200, profile(true, true)),
      '/api/v1/me/guardians': () => json(200, []),
      '/api/v1/me/guardians/invitations': () =>
        problem(400, 'common.validation_failed', 'Invalid.', {
          email: ["Enter the other person's email address, not your own."],
        }),
    });
    withSession(<MyGuardians />, ['learner']);

    await userEvent.type(await screen.findByLabelText(/Their email address/), 'me@example.co.ke');
    await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    expect(
      await screen.findByText("Enter the other person's email address, not your own.")
    ).toBeInTheDocument();
  });
});
