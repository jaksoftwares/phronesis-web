import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { TeacherStandingCard } from '@/features/staff/teacher-standing';
import { OnboardingCard, StandingNotice } from '@/features/teaching/onboarding-card';
import type { TeacherApplication } from '@/features/teaching/application';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teach',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'me', displayName: 'Chebet Kiprono', email: 'chebet@example.co.ke' },
  roles: ['teacher'],
  permissions: ['teacher.application'],
  surfaces: ['teach', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const approved = (overrides: Partial<TeacherApplication> = {}): TeacherApplication => ({
  started: true,
  status: 'Approved',
  isEditable: false,
  canSubmit: false,
  submittedAt: '2026-11-30T07:00:00Z',
  teacherStatus: 'Verified',
  details: null,
  competences: [],
  documents: [],
  requiredDocuments: [],
  history: [],
  interview: null,
  onboarding: {
    agreementVersion: 2,
    agreementTitle: 'Teacher agreement',
    agreementAccepted: false,
    agreementAcceptedAt: null,
    feePaid: false,
    fee: null,
  },
  standingReason: null,
  ...overrides,
});

describe('onboarding in the Teacher Arena', () => {
  it('asks for the current agreement version to be read and accepted', async () => {
    const calls = fakeApi({
      '/api/v1/me/teacher-application/agreement': () =>
        json(200, approved({ teacherStatus: 'Onboarding' })),
    });
    const { container } = withSession(<OnboardingCard application={approved()} />);

    expect(screen.getByRole('link', { name: /Read the Teacher agreement/ })).toHaveAttribute(
      'href',
      '/legal/teacher-agreement?version=2'
    );
    expect(screen.getByText(/Not paid yet/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Accept the agreement' }));
    expect(screen.getByText('Tick the box to accept the agreement.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);

    await userEvent.click(screen.getByRole('checkbox', { name: /I have read and accept/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Accept the agreement' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ version: 2 })
    );
  });

  it('once payments are released, gets the onboarding fee invoice and opens it', async () => {
    const calls = fakeApi({
      '/api/v1/features': () => json(200, ['plans']),
      '/api/v1/me/orders/onboarding-fee': () => json(200, { id: 'o1' }),
    });
    const priced = approved({
      teacherStatus: 'Onboarding',
      onboarding: {
        agreementVersion: 2,
        agreementTitle: 'Teacher agreement',
        agreementAccepted: true,
        agreementAcceptedAt: '2026-12-01T08:00:00Z',
        feePaid: false,
        fee: { amount: 1500, currency: 'KES', orderId: null },
      },
    });
    const { container } = withSession(<OnboardingCard application={priced} />);

    expect(await screen.findByText(/KES 1,500, paid once on M-PESA/)).toBeInTheDocument();
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Get your invoice' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/account/orders/o1'));
    expect(calls.some((c) => c.path === '/api/v1/me/orders/onboarding-fee')).toBe(true);
  });

  it('links an invoice already issued, and says nothing about paying until payments are released', async () => {
    fakeApi({ '/api/v1/features': () => json(200, ['plans']) });
    const fee = { amount: 1500, currency: 'KES', orderId: 'o9' };
    const onboarding = { ...approved().onboarding!, agreementAccepted: true, fee };
    const { unmount } = withSession(
      <OnboardingCard application={approved({ teacherStatus: 'Onboarding', onboarding })} />
    );
    expect(await screen.findByRole('link', { name: 'See your invoice' })).toHaveAttribute(
      'href',
      '/account/orders/o9'
    );
    unmount();

    fakeApi({ '/api/v1/features': () => json(200, []) });
    withSession(
      <OnboardingCard application={approved({ teacherStatus: 'Onboarding', onboarding })} />
    );
    expect(await screen.findByText(/Phronesis will contact you/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See your invoice' })).not.toBeInTheDocument();
  });

  it("says so when the agreement isn't published yet", () => {
    fakeApi({});
    withSession(
      <OnboardingCard
        application={approved({
          onboarding: {
            agreementVersion: null,
            agreementTitle: null,
            agreementAccepted: false,
            agreementAcceptedAt: null,
            feePaid: false,
            fee: null,
          },
        })}
      />
    );

    expect(screen.getByText(/hasn't published the teacher agreement yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept the agreement' })).not.toBeInTheDocument();
  });

  it('tells a suspended teacher why', () => {
    fakeApi({});
    withSession(
      <StandingNotice
        application={approved({
          teacherStatus: 'Suspended',
          standingReason: 'A complaint is being looked into.',
        })}
      />
    );

    expect(screen.getByText('Your teaching account is suspended')).toBeInTheDocument();
    expect(screen.getByText('Reason: A complaint is being looked into.')).toBeInTheDocument();
  });
});

describe("a teacher's standing in the Staff Console", () => {
  const standing = {
    userId: 't1',
    status: 'Onboarding',
    canTeach: false,
    agreementAcceptedAt: '2026-12-01T07:00:00Z',
    onboardingFeePaidAt: null,
    reason: null,
    changedAt: null,
    changedBy: null,
    canSuspend: true,
    canReinstate: false,
    canRevoke: true,
  };

  it('suspends with a reason', async () => {
    const calls = fakeApi({
      '/api/v1/admin/teachers/t1': () => json(200, standing),
      '/api/v1/admin/teachers/t1/standing': () =>
        json(200, { ...standing, status: 'Suspended', canSuspend: false, canReinstate: true }),
    });
    const { container } = withSession(<TeacherStandingCard userId="t1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Suspend teaching' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend teaching' }));
    expect(within(dialog).getByText(/Give the reason/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox'), 'A complaint is being looked into.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend teaching' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/standing'))?.body).toEqual({
        action: 'Suspend',
        reason: 'A complaint is being looked into.',
      })
    );
    expect(await screen.findByRole('button', { name: 'Lift the suspension' })).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('says when someone has not applied yet', async () => {
    fakeApi({
      '/api/v1/admin/teachers/t1': () => problem(404, 'people.teacher_not_found', 'Not found.'),
    });
    withSession(<TeacherStandingCard userId="t1" />);

    expect(await screen.findByText(/Hasn't started an application to teach/)).toBeInTheDocument();
  });
});
