import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { ticketForm } from '@/features/support/conversation';
import { GetHelpLink } from '@/features/support/get-help-link';
import { MyTicketPage, NewTicket } from '@/features/support/my-support';
import { SupportQueue, SupportTicketPage } from '@/features/support/staff-support';
import { likelyCategory, pageFrom } from '@/features/support/support';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const replace = vi.fn();
let pathname = '/account/orders';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => pathname,
}));

beforeEach(() => {
  pathname = '/account/orders';
  replace.mockClear();
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'me', displayName: 'Njeri Mwangi', email: 'njeri@phronesis.test' },
  roles: ['support_agent'],
  permissions: ['support.tickets', 'users.view'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function show(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const message = {
  id: 'm1',
  authorName: 'Otieno Ouma',
  byStaff: false,
  internal: false,
  body: 'My payment is missing.',
  attachments: [],
  createdAt: '2026-12-15T08:00:00Z',
};

const mine = {
  id: 't1',
  reference: 'T-00042',
  subject: 'Missing payment',
  category: 'Payments',
  status: 'Open',
  pagePath: '/account/orders',
  createdAt: '2026-12-15T08:00:00Z',
  resolvedAt: null,
  closedAt: null,
  rating: null,
  ratingComment: null,
  canReply: true,
  canRate: false,
  messages: [message],
};

const desk = {
  id: 't1',
  reference: 'T-00042',
  subject: 'Missing payment',
  category: 'Payments',
  priority: 'High',
  status: 'Open',
  pagePath: '/account/orders',
  requester: { id: 'u1', name: 'Otieno Ouma', email: 'otieno@phronesis.test' },
  assigneeUserId: null,
  assigneeName: null,
  escalated: false,
  escalatedAt: null,
  escalationReason: null,
  firstResponseDue: '2026-12-15T10:00:00Z',
  firstRespondedAt: null,
  resolveDue: '2026-12-17T10:00:00Z',
  resolvedAt: null,
  closedAt: null,
  responseOverdue: true,
  resolutionOverdue: false,
  rating: null,
  ratingComment: null,
  createdAt: '2026-12-15T08:00:00Z',
  lastActivityAt: '2026-12-15T08:00:00Z',
  messages: [
    message,
    {
      ...message,
      id: 'm2',
      authorName: 'Amina Ali',
      byStaff: true,
      internal: true,
      body: 'Check the paybill.',
    },
  ],
};

describe('asking for help', () => {
  it('accepts only pages in this app, and guesses the subject from them', () => {
    expect(pageFrom('/learn/classes')).toBe('/learn/classes');
    expect(pageFrom('//evil.test')).toBeNull();
    expect(pageFrom('https://evil.test')).toBeNull();
    expect(likelyCategory('/account/orders/o1')).toBe('Payments');
    expect(likelyCategory('/learn/classes')).toBe('Classes');
    expect(likelyCategory('/staff/users')).toBe('');
  });

  it('carries the current page from any screen, but not from the help pages', () => {
    const { unmount } = show(<GetHelpLink />);
    expect(screen.getByRole('link', { name: 'Get help' })).toHaveAttribute(
      'href',
      '/support/new?from=%2Faccount%2Forders'
    );
    unmount();
    pathname = '/support/t1';
    show(<GetHelpLink />);
    expect(screen.getByRole('link', { name: 'Get help' })).toHaveAttribute('href', '/support');
  });

  it('puts every field and file in the form', () => {
    const files = [new File(['a'], 'a.png'), new File(['b'], 'b.pdf')];
    const form = ticketForm({ body: 'Hi', pagePath: '/plans' }, files);
    expect(form.get('pagePath')).toBe('/plans');
    expect(form.getAll('files')).toHaveLength(2);
  });

  it('asks for what is missing, then sends the request and opens it', async () => {
    const calls = fakeApi({ '/api/v1/me/support-tickets': () => json(200, mine) });
    const { container } = show(<NewTicket page="/account/orders" />);
    expect(screen.getByText('/account/orders')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveTextContent('Payments and subscriptions');
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByText('Give your request a short subject.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await userEvent.type(screen.getByLabelText(/^Subject/), 'Missing payment');
    await userEvent.type(screen.getByLabelText(/^Your message/), 'My payment is missing.');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/support/t1'));
    expect(calls.some((c) => c.method === 'POST')).toBe(true);
  });

  it('says why a request was refused and keeps what was typed', async () => {
    fakeApi({
      '/api/v1/me/support-tickets': () =>
        problem(409, 'support.too_many_open', 'You have 10 requests still open.'),
    });
    show(<NewTicket page="/plans" />);
    await userEvent.type(screen.getByLabelText(/^Subject/), 'Plans');
    await userEvent.type(screen.getByLabelText(/^Your message/), 'Which plan?');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/10 requests still open/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Your message/)).toHaveValue('Which plan?');
  });

  it('rates a resolved request, and offers no reply on a closed one', async () => {
    const closed = { ...mine, status: 'Closed', canReply: false, canRate: true };
    const calls = fakeApi({
      '/api/v1/me/support-tickets/t1': () => json(200, closed),
      '/api/v1/me/support-tickets/t1/rating': () =>
        json(200, { ...closed, canRate: false, rating: 4 }),
    });
    const { container } = show(<MyTicketPage id="t1" />);
    await userEvent.click(await screen.findByRole('radio', { name: '4: Good' }));
    expect(screen.queryByLabelText(/^Your reply/)).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Send rating' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/rating'))?.body).toEqual({
        rating: 4,
        comment: null,
      })
    );
  });
});

describe('the help desk', () => {
  it('filters the queue', async () => {
    const calls = fakeApi({
      '/api/v1/admin/support-tickets/agents': () => json(200, [{ id: 'a1', name: 'Amina Ali' }]),
      '/api/v1/admin/support-tickets': () =>
        json(200, {
          data: [{ ...desk, requesterName: 'Otieno Ouma' }],
          meta: { pagination: { page: 1, size: 25, totalItems: 1, totalPages: 1 } },
        }),
    });
    const { container } = show(<SupportQueue />);
    expect(await screen.findByRole('link', { name: 'T-00042: Missing payment' })).toHaveAttribute(
      'href',
      '/staff/support/t1'
    );
    expect(screen.getByText('Reply overdue')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Escalated only' }));
    await waitFor(() =>
      expect(
        calls.some((c) => c.query.get('escalated') === 'true' && !c.query.has('overdue'))
      ).toBe(true)
    );
  });

  it('marks internal notes, and makes clear which kind is being written', async () => {
    const calls = fakeApi({
      '/api/v1/admin/support-tickets/agents': () => json(200, []),
      '/api/v1/admin/support-tickets/t1': () => json(200, desk),
      '/api/v1/admin/support-tickets/t1/messages': () => json(200, desk),
      '/api/v1/admin/support-tickets/t1/escalate': () => json(200, { ...desk, escalated: true }),
    });
    const { container } = show(<SupportTicketPage id="t1" />);
    expect(await screen.findByText('Check the paybill.')).toBeInTheDocument();
    expect(screen.getByText('Internal note', { selector: 'span' })).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('radio', { name: 'Internal note, for staff only' }));
    expect(screen.getByText('Only staff see this.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Internal note\b(?!,)/), 'Found it.');
    await userEvent.click(screen.getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/messages'))).toBe(true));

    await userEvent.click(screen.getByRole('button', { name: 'Escalate' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'Refund over my limit');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send to the admins' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/escalate'))?.body).toEqual({
        reason: 'Refund over my limit',
      })
    );
  });
});
