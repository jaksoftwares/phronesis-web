import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { ApplicationReview } from '@/features/staff/teacher-review/application-review';
import { ApplicationsQueue } from '@/features/staff/teacher-review/applications-queue';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/teacher-applications',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'rev', displayName: 'Akinyi Odhiambo', email: 'akinyi@phronesis.co.ke' },
  roles: ['academic_reviewer'],
  permissions: ['teachers.review'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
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

const reference = {
  counties: [{ code: 39, name: 'Bungoma' }],
  levels: [
    { code: 'junior_school', name: 'Junior School' },
    { code: 'senior_school', name: 'Senior School' },
  ],
  grades: [
    {
      number: 10,
      name: 'Grade 10',
      level: 'senior_school',
      subjects: [{ code: 'chemistry', name: 'Chemistry' }],
    },
  ],
};

const page = (data: unknown[]) => ({
  data,
  meta: { pagination: { page: 1, size: 20, totalItems: data.length, totalPages: 1 } },
});

describe('review queue', () => {
  it('lists applications by stage, with whose they are', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/teacher-applications': () =>
        json(
          200,
          page([
            {
              id: 'a1',
              applicantName: 'Wafula Simiyu',
              applicantEmail: 'wafula@example.co.ke',
              countyCode: 39,
              status: 'Submitted',
              submittedAt: '2026-11-30T07:00:00Z',
              submissions: 2,
              reviewerName: 'Akinyi Odhiambo',
              assignedToYou: true,
            },
          ])
        ),
    });
    const { container } = withSession(<ApplicationsQueue />);

    expect(await screen.findByRole('link', { name: 'Wafula Simiyu' })).toHaveAttribute(
      'href',
      '/staff/teacher-applications/a1'
    );
    expect(screen.getByText('2nd submission')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(await screen.findByText('Bungoma')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('tab', { name: 'Decided' }));
    await waitFor(() =>
      expect(calls.some((c) => c.path.endsWith('/teacher-applications'))).toBe(true)
    );
    await userEvent.click(screen.getByRole('switch', { name: 'Only mine' }));
    await waitFor(() => expect(calls.length).toBeGreaterThanOrEqual(3));
  });
});

const review = (overrides: Record<string, unknown> = {}) => ({
  id: 'a1',
  status: 'UnderReview',
  applicantUserId: 'teacher-1',
  applicant: { name: 'Wafula Simiyu', email: 'wafula@example.co.ke' },
  submittedAt: '2026-11-30T07:00:00Z',
  submissions: 1,
  decidedAt: null,
  reviewer: { id: 'rev', name: 'Akinyi Odhiambo' },
  assignedToYou: true,
  isYourOwn: false,
  teacherStatus: 'Applicant',
  details: {
    dateOfBirth: '1988-03-09',
    countyCode: 39,
    phoneNumber: '+254722111222',
    bio: 'I teach Chemistry to Senior School learners.',
    yearsOfExperience: 11,
    tscNumber: null,
    qualifications: [
      { title: 'BSc Education', institution: 'Moi University', yearCompleted: 2012 },
    ],
  },
  competences: [{ grade: 10, subjectCode: 'chemistry' }],
  documents: [
    {
      id: 'd1',
      type: 'NationalId',
      fileName: 'id.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1000,
      uploadedAt: '2026-11-29T07:00:00Z',
      status: 'Pending',
      reviewNote: null,
    },
  ],
  requiredDocuments: [{ type: 'NationalId', provided: true }],
  checklist: [
    { check: 'IdentityConfirmed', done: true },
    { check: 'GoodConductConfirmed', done: false },
  ],
  notes: [],
  interview: null,
  history: [
    {
      status: 'UnderReview',
      at: '2026-11-30T08:00:00Z',
      actor: 'Akinyi Odhiambo',
      byApplicant: false,
      note: null,
    },
  ],
  approvalBlockers: ['accept a document of each required kind (1 still to accept).'],
  ...overrides,
});

describe('reviewing an application', () => {
  it('accepts a document, keeps approval blocked until ready, and asks for a reason to send back', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/teacher-applications/a1': () => json(200, review()),
      '/api/v1/admin/teacher-applications/a1/documents/d1/review': () =>
        json(200, review({ documents: [{ ...review().documents[0], status: 'Accepted' }] })),
      '/api/v1/admin/teacher-applications/a1/decision': () =>
        json(200, review({ status: 'ChangesRequested' })),
    });
    const { container } = withSession(<ApplicationReview id="a1" />);

    expect(
      await screen.findByRole('heading', { name: 'Wafula Simiyu', level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(
      within(screen.getByRole('list', { name: 'Before approving' })).getByText(/accept a document/)
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Accept id.pdf' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/d1/review'))?.body).toEqual({
        accepted: true,
        note: null,
      })
    );

    await userEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }));
    expect(
      within(dialog).getByText('Explain the reason, so the applicant knows what to do.')
    ).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Upload a clearer ID.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/decision'))?.body).toEqual({
        decision: 'RequestChanges',
        note: 'Upload a clearer ID.',
      })
    );
  }, 20_000);

  it('sends the interview time as Kenya time', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/teacher-applications/a1': () => json(200, review()),
      '/api/v1/admin/teacher-applications/a1/interview': () =>
        json(200, review({ status: 'InterviewScheduled' })),
    });
    withSession(<ApplicationReview id="a1" />);

    await userEvent.type(await screen.findByLabelText(/Date and time/), '2026-12-03T10:30');
    await userEvent.type(
      screen.getByLabelText(/Google Meet link/),
      'https://meet.google.com/abc-defg-hij'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Invite to interview' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/interview'))?.body).toEqual({
        at: '2026-12-03T10:30:00+03:00',
        meetLink: 'https://meet.google.com/abc-defg-hij',
      })
    );
  });

  it("offers to take over someone else's review, and no decisions until then", async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/admin/teacher-applications/a1': () =>
        json(200, review({ assignedToYou: false, reviewer: { id: 'x', name: 'Otieno Were' } })),
    });
    withSession(<ApplicationReview id="a1" />);

    expect(
      await screen.findByRole('button', { name: 'Take over this review' })
    ).toBeInTheDocument();
    expect(screen.getByText('Otieno Were')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept id.pdf' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open id.pdf' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add note' })).toBeInTheDocument();
  });
});
