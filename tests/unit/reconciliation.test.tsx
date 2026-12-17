import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { Reconciliation } from '@/features/commerce/reconciliation';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/staff/reconciliation',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const finance: Session = {
  user: { id: 'f1', displayName: 'Wambui Njoroge', email: 'wambui@phronesis.co.ke' },
  roles: ['finance_admin'],
  permissions: ['finance.reports', 'orders.view'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: finance }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const report = {
  from: '2026-12-01T05:00:00Z',
  to: '2026-12-05T09:00:00Z',
  statementLines: 2,
  paidIn: 16000,
  withdrawn: 0,
  problems: 1,
  lines: [
    {
      outcome: 'MissingFromStatement',
      code: 'SKL4ABCD99',
      at: '2026-12-04T10:00:00Z',
      statementAmount: null,
      recordedAmount: 8000,
      account: null,
      reference: 'PHX-10009',
      orderId: '99999999-9999-4999-8999-999999999999',
      otherParty: null,
    },
    {
      outcome: 'Matched',
      code: 'SKL4ABCD12',
      at: '2026-12-03T10:00:00Z',
      statementAmount: 8000,
      recordedAmount: 8000,
      account: 'PHX-10001',
      reference: 'PHX-10001',
      orderId: '66666666-6666-4666-8666-666666666666',
      otherParty: '2547******78 - MARY',
    },
  ],
};

const csv = () =>
  new File(['Receipt No.,Completion Time\n'], 'statement.csv', { type: 'text/csv' });

describe('reconciliation', () => {
  it('reconciles a statement, problems first, and can show everything', async () => {
    const calls = fakeApi({ '/api/v1/admin/reconciliation': () => json(200, report) });
    const { container } = withSession(<Reconciliation />);

    await userEvent.upload(screen.getByLabelText(/Statement \(CSV\)/), csv());
    await userEvent.click(screen.getByRole('button', { name: 'Reconcile' }));

    expect(await screen.findByText('1 to look into')).toBeInTheDocument();
    expect(screen.getByText('Not on the statement')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PHX-10009' })).toHaveAttribute(
      'href',
      '/staff/orders/99999999-9999-4999-8999-999999999999'
    );
    expect(screen.queryByText('SKL4ABCD12')).not.toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('switch', { name: 'Only what needs looking into' }));
    expect(screen.getByText('SKL4ABCD12')).toBeInTheDocument();
    expect(calls[0]?.method).toBe('POST');
  });

  it('says when the file is not a Paybill statement', async () => {
    fakeApi({
      '/api/v1/admin/reconciliation': () =>
        problem(400, 'common.validation_failed', 'Invalid', {
          file: ["This doesn't look like an M-PESA Paybill statement."],
        }),
    });
    withSession(<Reconciliation />);

    await userEvent.upload(screen.getByLabelText(/Statement \(CSV\)/), csv());
    await userEvent.click(screen.getByRole('button', { name: 'Reconcile' }));
    expect(
      await screen.findByText("This doesn't look like an M-PESA Paybill statement.")
    ).toBeInTheDocument();
  });

  it('downloads an export for the chosen dates', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:csv'), revokeObjectURL: vi.fn() })
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const calls = fakeApi({
      '/api/v1/admin/finance-exports/Payments': () =>
        new Response(new Blob(['code']), {
          status: 200,
          headers: {
            'content-type': 'text/csv',
            'content-disposition': 'attachment; filename="Phronesis payments.csv"',
          },
        }),
    });
    withSession(<Reconciliation />);

    const from = screen.getByLabelText('From');
    await userEvent.clear(from);
    await userEvent.type(from, '2026-11-01');
    await userEvent.click(screen.getByRole('button', { name: 'Payments reported' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(calls.at(-1)?.query.get('from')).toBe('2026-11-01');
    click.mockRestore();
  });
});
