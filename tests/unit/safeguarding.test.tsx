import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { MyPrivacy } from '@/features/privacy/my-privacy';
import { DataRequestPage, DataRequests } from '@/features/privacy/staff-privacy';
import {
  BlockTeacherButton,
  MyRestrictions,
  MySafety,
  RestrictionsNotice,
} from '@/features/safeguarding/my-safety';
import { ReportConcern } from '@/features/safeguarding/report-concern';
import { ConcernPage, ConcernsQueue } from '@/features/safeguarding/staff-concerns';
import { RestrictionsList, Takedowns } from '@/features/safeguarding/staff-restrictions';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

let query = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query),
  usePathname: () => '/account/concerns',
}));

beforeEach(() => {
  query = '';
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'me', displayName: 'Amina Ali', email: 'amina@phronesis.test' },
  roles: ['admin', 'guardian'],
  permissions: [
    'safeguarding.concerns',
    'safeguarding.restrict',
    'content.takedown',
    'content.manage',
    'privacy.requests',
    'users.view',
  ],
  surfaces: ['staff', 'account', 'family'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function show(ui: ReactNode, as: Session = session) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: as }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const page = (data: unknown[]) =>
  json(200, {
    data,
    meta: { pagination: { page: 1, size: 20, totalItems: data.length, totalPages: 1 } },
  });

const at = '2026-12-15T08:00:00Z';

const restriction = {
  id: 'r1',
  userId: 'u1',
  personName: 'Otieno Ouma',
  kind: 'Teaching',
  reason: 'While we look into a class.',
  concernId: 'c1',
  imposedBy: 'Amina Ali',
  startsAt: at,
  endsAt: null,
  active: true,
  liftedAt: null,
  liftedBy: null,
};

const summary = {
  id: 'c1',
  reference: 'C-00007',
  subject: 'Person',
  about: 'Otieno Ouma',
  severity: 'High',
  status: 'New',
  assigneeUserId: null,
  assigneeName: null,
  escalated: false,
  pickUpDue: at,
  overdue: true,
  raisedAt: at,
  outcome: null,
};

const concern = {
  id: 'c1',
  reference: 'C-00007',
  subject: 'Person',
  subjectId: 'u1',
  person: { id: 'u1', name: 'Otieno Ouma', email: 'otieno@phronesis.test' },
  excerpt: null,
  raisedBy: { id: 'u2', name: 'Njeri Mwangi', email: 'njeri@phronesis.test' },
  description: 'He asked for my phone number.',
  raisedAt: at,
  severity: 'High',
  status: 'New',
  assigneeUserId: null,
  assigneeName: null,
  pickUpDue: at,
  overdue: true,
  pickedUpAt: null,
  escalatedAt: null,
  outcome: null,
  closedAt: null,
  records: [{ id: 'n1', kind: 'Escalated', text: 'Nobody took it on.', by: null, at }],
  restrictions: [],
  others: [],
};

const handlers = [{ id: 'me', name: 'Amina Ali' }];
const DESK = '/api/v1/admin/concerns';

describe('telling us about a concern', () => {
  it('says who to call when someone is in danger, and sends what was written', async () => {
    const calls = fakeApi({
      '/api/v1/me/concerns': () => json(200, { id: 'c1', reference: 'C-00007' }),
    });
    const user = userEvent.setup();
    show(<ReportConcern subject="Person" subjectId="u1" about="Otieno Ouma" />);

    await user.click(screen.getByRole('button', { name: 'Report a concern: Otieno Ouma' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Send to staff' })).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/What worries you/), ' He asked for my number. ');
    expect(within(dialog).queryByText(/116 for Childline Kenya/)).toBeNull();
    await user.click(within(dialog).getByLabelText('Someone may be in danger now'));
    expect(within(dialog).getByText(/116 for Childline Kenya/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Send to staff' }));

    expect(await screen.findByText(/Your reference is C-00007/)).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({
      subject: 'Person',
      subjectId: 'u1',
      description: 'He asked for my number.',
      inDanger: true,
    });
  });

  it('keeps what was written when sending fails', async () => {
    fakeApi({
      '/api/v1/me/concerns': () =>
        problem(409, 'safeguarding.about_yourself', 'You can’t report yourself.'),
    });
    const user = userEvent.setup();
    show(<ReportConcern subject="Person" subjectId="me" />);
    await user.click(screen.getByRole('button', { name: 'Report a concern' }));
    await user.type(await screen.findByLabelText(/What worries you/), 'Me');
    await user.click(screen.getByRole('button', { name: 'Send to staff' }));
    expect(await screen.findByText('You can’t report yourself.')).toBeInTheDocument();
    expect(screen.getByLabelText(/What worries you/)).toHaveValue('Me');
  });

  it('lists concerns and blocked teachers, and unblocks only where allowed', async () => {
    const calls = fakeApi({
      '/api/v1/me/concerns': () =>
        page([
          {
            id: 'c1',
            reference: 'C-00007',
            subject: 'ClassAnswer',
            description: 'A rude answer.',
            raisedAt: at,
            closed: true,
            closedAt: at,
          },
        ]),
      '/api/v1/me/blocked-teachers': () =>
        json(200, [
          {
            id: 'b1',
            learnerName: 'Njeri',
            teacherUserId: 't1',
            teacherName: 'Otieno Ouma',
            blockedAt: at,
            canRemove: true,
          },
          {
            id: 'b2',
            learnerName: 'Njeri',
            teacherUserId: 't2',
            teacherName: 'Wanjiru Kamau',
            blockedAt: at,
            canRemove: false,
          },
        ]),
      '/api/v1/me/blocked-teachers/b1': () => json(204),
    });
    const user = userEvent.setup();
    const { container } = show(<MySafety />);
    expect(await screen.findByText('C-00007: A class answer')).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();
    expect(await screen.findByText(/Only whoever blocked them can undo this/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Unblock/ })).toHaveLength(1);
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole('button', { name: 'Unblock Otieno Ouma for Njeri' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Unblock' })
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/b1'))).toBe(true)
    );
  });

  it('lets a guardian block a teacher for the learner they choose', async () => {
    const calls = fakeApi({
      '/api/v1/me/linked-learners': () =>
        json(200, [{ linkId: 'l1', learnerId: 'p1', name: 'Njeri', status: 'Active' }]),
      '/api/v1/me/blocked-teachers': () => json(200, { id: 'b1' }),
    });
    const user = userEvent.setup();
    show(<BlockTeacherButton teacher={{ userId: 't1', name: 'Otieno Ouma' }} area="family" />);
    await user.click(screen.getByRole('button', { name: 'Block Otieno Ouma' }));
    const block = await screen.findByRole('button', { name: 'Block teacher' });
    await waitFor(() => expect(block).toBeEnabled());
    await user.click(block);
    expect(await screen.findByText('Otieno Ouma is blocked.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      teacherUserId: 't1',
      learnerId: 'p1',
    });
  });

  it('says what is restricted, why and until when, and stays quiet when nothing is', async () => {
    let mine: unknown[] = [
      { kind: 'Booking', reason: 'Two missed classes.', startsAt: at, endsAt: null },
    ];
    fakeApi({ '/api/v1/me/restrictions': () => json(200, mine) });
    const first = show(
      <>
        <RestrictionsNotice />
        <MyRestrictions />
      </>
    );
    expect(await screen.findByText('You can’t book live classes')).toBeInTheDocument();
    expect(screen.getByText('Two missed classes.')).toBeInTheDocument();
    expect(screen.getByText(/Until staff lift it/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See why' })).toBeInTheDocument();
    first.unmount();

    mine = [];
    show(
      <>
        <RestrictionsNotice />
        <MyRestrictions />
      </>
    );
    expect(await screen.findByText('Nothing is restricted')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See why' })).toBeNull();
  });
});

describe('working through concerns', () => {
  it('narrows to one person from the address, and shows what is overdue', async () => {
    query = 'about=u1';
    const calls = fakeApi({
      [DESK]: () => page([summary]),
      [`${DESK}/handlers`]: () => json(200, handlers),
    });
    const { container } = show(<ConcernsQueue />);
    expect(await screen.findByRole('link', { name: 'C-00007: Otieno Ouma' })).toHaveAttribute(
      'href',
      '/staff/concerns/c1'
    );
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(calls.find((c) => c.path === DESK)!.query.get('about')).toBe('u1');
    await expectNoA11yViolations(container);
  });

  it('takes one on, restricts the person for it, and closes it with a finding', async () => {
    let current: Record<string, unknown> = concern;
    const calls = fakeApi({
      [DESK]: () => page([]),
      [`${DESK}/handlers`]: () => json(200, handlers),
      [`${DESK}/c1`]: () => json(200, current),
      [`${DESK}/c1/assign`]: () => {
        current = {
          ...current,
          status: 'InProgress',
          assigneeUserId: 'me',
          assigneeName: 'Amina Ali',
          pickedUpAt: at,
          overdue: false,
        };
        return json(200, current);
      },
      '/api/v1/admin/users/u1/restrictions': () => {
        current = { ...current, restrictions: [restriction] };
        return json(200, restriction);
      },
      [`${DESK}/c1/close`]: () => {
        current = { ...current, status: 'Closed', outcome: 'ActionTaken', closedAt: at };
        return json(200, current);
      },
    });
    const user = userEvent.setup();
    const { container } = show(<ConcernPage id="c1" />);
    expect(await screen.findByText('He asked for my phone number.')).toBeInTheDocument();
    expect(screen.getByText(/Automatic/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take down' })).toBeNull();
    await expectNoA11yViolations(container);

    await user.click(await screen.findByRole('button', { name: 'Take this on' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Take this on' })).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Add a restriction' }));
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('combobox', { name: /What can’t they do/ }));
    await user.click(await screen.findByRole('option', { name: 'Teaching classes' }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Classes already planned stay/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Why\?/), 'While we look into a class.');
    await user.type(within(dialog).getByLabelText(/Last day/), '2027-01-31');
    await user.click(within(dialog).getByRole('button', { name: 'Restrict' }));
    expect(await screen.findByText('Restrictions on this person')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/restrictions'))!.body).toEqual({
      kind: 'Teaching',
      reason: 'While we look into a class.',
      endsAt: '2027-01-31T23:59:59+03:00',
      concernId: 'c1',
    });

    await user.click(screen.getByRole('button', { name: 'Close concern' }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /Action taken/ }));
    await user.type(within(dialog).getByLabelText(/What you found and did/), 'Spoke to them.');
    await user.click(within(dialog).getByRole('button', { name: 'Close it' }));
    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/close'))!.body).toEqual({
      outcome: 'ActionTaken',
      finding: 'Spoke to them.',
    });
  });

  it('takes a resource down for the concern about it', async () => {
    const calls = fakeApi({
      [`${DESK}/handlers`]: () => json(200, handlers),
      [`${DESK}/c1`]: () =>
        json(200, { ...concern, subject: 'Resource', subjectId: 'res1', excerpt: 'Form 2 Paper' }),
      '/api/v1/admin/takedowns/res1': () => json(200, {}),
    });
    const user = userEvent.setup();
    show(<ConcernPage id="c1" />);
    expect(await screen.findByRole('link', { name: 'Open the resource' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take down' }));
    await user.type(await screen.findByLabelText(/Why is it being taken down/), 'Copied.');
    await user.click(screen.getByRole('button', { name: 'Take it down' }));
    expect(await screen.findByText('Taken down. The authors are being told.')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/res1'))!.body).toEqual({
      reason: 'Copied.',
      concernId: 'c1',
    });
  });

  it('lifts a restriction after asking', async () => {
    const calls = fakeApi({
      '/api/v1/admin/restrictions': () => page([restriction]),
      '/api/v1/admin/restrictions/r1/lift': () => json(200, restriction),
    });
    const user = userEvent.setup();
    show(<RestrictionsList />);
    await user.click(await screen.findByRole('button', { name: /^Lift/ }));
    expect(
      await screen.findByText('Otieno Ouma can teach live classes again, and is told.')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lift restriction' }));
    expect(await screen.findByText('Lifted.')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/admin/restrictions')!.query.get('active')).toBe(
      'true'
    );
  });

  it('puts a resource back, and offers nothing for one hidden for good', async () => {
    const takedown = {
      resourceId: 'res1',
      reference: 'R-1',
      title: 'Form 2 Paper',
      type: 'PastPaper',
      authorUserId: 'u1',
      authorName: 'Otieno Ouma',
      takenDownAt: at,
      takenDownBy: 'Amina Ali',
      reason: 'Copied.',
      final: false,
    };
    const calls = fakeApi({
      '/api/v1/admin/takedowns': () =>
        page([takedown, { ...takedown, resourceId: 'res2', title: 'Old notes', final: true }]),
      '/api/v1/admin/takedowns/res1/restore': () => json(204),
    });
    const user = userEvent.setup();
    const { container } = show(<Takedowns />);
    await user.click(await screen.findByRole('button', { name: 'Put back Form 2 Paper' }));
    expect(screen.queryByRole('button', { name: 'Put back Old notes' })).toBeNull();
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Put it back' })
    );
    expect(await screen.findByText('It is back.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/res1/restore'))).toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await expectNoA11yViolations(container);
  });
});

const request = {
  id: 'd1',
  kind: 'Deletion',
  status: 'Requested',
  userId: 'u1',
  personName: 'Otieno Ouma',
  requestedBy: 'u1',
  requestedByName: 'Otieno Ouma',
  requestedAt: at,
  decideBy: '2026-12-29T08:00:00Z',
  overdue: false,
  decidedByName: null,
  decidedAt: null,
  finishedAt: null,
  problem: null,
};

const detail = {
  request,
  personEmail: 'otieno@phronesis.test',
  reason: 'I finished school.',
  refusalReason: null,
  guardianAgreement: null,
  needsGuardianAgreement: false,
  blockers: [],
  notes: [],
};

const REQUESTS = '/api/v1/admin/data-requests';

describe('your data', () => {
  it('offers a ready copy, and takes a deletion request back', async () => {
    const mine = {
      forSomeoneElse: false,
      personName: 'Amina Ali',
      requestedAt: at,
      decideBy: null,
      finishedAt: null,
      refusalReason: null,
      problem: null,
      sizeBytes: null,
      expiresAt: null,
      canWithdraw: false,
    };
    const calls = fakeApi({
      '/api/v1/me/data-requests': () =>
        json(200, [
          {
            ...mine,
            id: 'd2',
            kind: 'Copy',
            status: 'Completed',
            sizeBytes: 2 * 1024 * 1024,
            expiresAt: '2026-12-22T08:00:00Z',
          },
          { ...mine, id: 'd1', kind: 'Deletion', status: 'Requested', canWithdraw: true },
        ]),
      '/api/v1/me/data-requests/d1': () => json(204),
      '/api/v1/me/linked-learners': () => json(200, []),
    });
    const user = userEvent.setup();
    const { container } = show(<MyPrivacy />);
    expect(await screen.findByRole('button', { name: 'Download (2.0 MB)' })).toBeInTheDocument();
    expect(screen.getByText('Waiting for staff')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole('button', { name: 'Take this request back' }));
    await user.click(await screen.findByRole('button', { name: 'Take it back' }));
    expect(await screen.findByText('Taken back. Nothing will be deleted.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/d1'))).toBe(true);
  });

  it('lets a guardian ask only for learners under 18', async () => {
    const calls = fakeApi({
      '/api/v1/me/data-requests': () => json(200, []),
      '/api/v1/me/linked-learners': () =>
        json(200, [
          { linkId: 'l1', learnerId: 'p1', name: 'Njeri', status: 'Active', isMinor: true },
          { linkId: 'l2', learnerId: 'p2', name: 'Kevin', status: 'Active', isMinor: false },
        ]),
      '/api/v1/me/data-requests/deletion': () => json(202, {}),
    });
    const user = userEvent.setup();
    show(<MyPrivacy />);
    await screen.findByText(/a learner under 18 linked to you/);
    await user.click(screen.getByRole('button', { name: 'Ask to delete an account' }));
    await user.click(await screen.findByRole('combobox', { name: /Whose account/ }));
    expect(screen.queryByRole('option', { name: 'Kevin' })).toBeNull();
    await user.click(screen.getByRole('option', { name: 'Njeri' }));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/We’ve received your request/)).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/deletion'))!.body).toEqual({
      learnerId: 'p1',
      reason: null,
    });
  });
});

describe('deciding on data requests', () => {
  it('opens on those waiting for a decision', async () => {
    const calls = fakeApi({ [REQUESTS]: () => page([request]) });
    const { container } = show(<DataRequests />);
    expect(
      await screen.findByRole('link', { name: 'Account deletion: Otieno Ouma' })
    ).toHaveAttribute('href', '/staff/privacy/d1');
    expect(calls[0]!.query.get('status')).toBe('Requested');
    await expectNoA11yViolations(container);
  });

  it('holds approval back until everything is settled', async () => {
    fakeApi({
      [`${REQUESTS}/d1`]: () => json(200, { ...detail, blockers: ['They have a class booked.'] }),
    });
    show(<DataRequestPage id="d1" />);
    expect(await screen.findByText('They have a class booked.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve deletion' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Refuse' })).toBeEnabled();
  });

  it('asks which guardian agreed before approving for a learner under 18', async () => {
    const calls = fakeApi({
      [REQUESTS]: () => page([]),
      [`${REQUESTS}/d1`]: () => json(200, { ...detail, needsGuardianAgreement: true }),
      [`${REQUESTS}/d1/approve`]: () =>
        json(200, { ...detail, request: { ...request, status: 'Withdrawn' } }),
    });
    const user = userEvent.setup();
    show(<DataRequestPage id="d1" />);
    await user.click(await screen.findByRole('button', { name: 'Approve deletion' }));
    const confirm = await screen.findByRole('button', { name: 'Delete the account' });
    expect(confirm).toBeDisabled();
    await user.type(screen.getByLabelText(/Which guardian agreed/), 'Her mother, by phone.');
    await user.click(confirm);
    expect(await screen.findByText('Approved. The account is being deleted.')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/approve'))!.body).toEqual({
      guardianAgreement: 'Her mother, by phone.',
    });
  });

  it('leaves a request about oneself to someone else', async () => {
    fakeApi({
      [`${REQUESTS}/d1`]: () => json(200, { ...detail, request: { ...request, userId: 'me' } }),
    });
    show(<DataRequestPage id="d1" />);
    expect(await screen.findByText(/Someone else has to decide/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve deletion' })).toBeNull();
  });
});
