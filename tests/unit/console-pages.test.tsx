import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { LegalPublishing } from '@/features/staff/legal-publishing';
import { eventDetail, eventLabel, SecurityEvents } from '@/features/staff/security-events';
import { ApiProvider } from '@/lib/api/provider';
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
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

const owner: Session = {
  user: { id: 'me', displayName: 'Njeri Mwangi', email: 'njeri@phronesis.test' },
  roles: ['super_admin'],
  permissions: ['legal.publish', 'security.view_events'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
};

function withConsole(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: owner }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const page = (data: unknown[]) => ({
  data,
  meta: { pagination: { page: 1, size: 25, totalItems: data.length, totalPages: 1 } },
});

describe('security events', () => {
  it('describes events in plain words, with useful detail only', () => {
    expect(eventLabel('auth.account_locked')).toBe(
      'Signing in paused after too many wrong attempts'
    );
    expect(eventLabel('auth.something_new')).toBe('auth.something_new');
    expect(eventDetail({ type: 'access.role_granted', detail: 'finance_admin' })).toBe(
      'Finance Admin'
    );
    expect(eventDetail({ type: 'auth.session_revoked', detail: '0190-session-id' })).toBeNull();
  });

  it('lists events for one person when opened from their page', async () => {
    searchParams = new URLSearchParams({ user: 'u1' });
    fakeApi({
      '/api/v1/admin/security-events/types': () => json(200, ['auth.sign_in_succeeded']),
      '/api/v1/admin/security-events': () =>
        json(
          200,
          page([
            {
              id: 'e1',
              type: 'auth.sign_in_succeeded',
              occurredAt: '2026-11-30T08:00:00Z',
              userId: 'u1',
              userName: 'Otieno Ouma',
              userEmail: 'otieno@phronesis.test',
              ipAddress: '41.90.1.2',
              device: 'Chrome on Android',
              detail: null,
            },
          ])
        ),
    });
    const { container } = withConsole(<SecurityEvents />);

    expect(await screen.findByText('Signed in')).toBeInTheDocument();
    expect(
      screen.getByText('Showing events for Otieno Ouma.', { exact: false })
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });
});

describe('publishing legal documents', () => {
  const routes = (published: unknown[] = []) => ({
    '/api/v1/admin/legal-documents': ({ method, body }: { method: string; body: unknown }) => {
      if (method === 'POST') {
        published.push(body);
        return json(201, {});
      }
      return json(200, []);
    },
    '/api/v1/legal/terms': () =>
      json(200, {
        kind: 'Terms',
        version: 1,
        title: 'Terms of use',
        body: '## 1. Using Phronesis\n\nBe kind.',
        changeSummary: null,
        publishedAt: '2026-11-20T08:00:00Z',
      }),
  });

  it('starts from the current text and needs a summary of what changed', async () => {
    const published: unknown[] = [];
    fakeApi(routes(published));
    const { container } = withConsole(<LegalPublishing />);

    expect(await screen.findByText('This will be version 2')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Text/)).toHaveValue('## 1. Using Phronesis\n\nBe kind.');
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: 'Publish version 2' }));
    expect(await screen.findByText(/Say what changed/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/What changed/), 'Clearer wording.');
    await userEvent.click(screen.getByRole('button', { name: 'Publish version 2' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish' })
    );

    await waitFor(() =>
      expect(published[0]).toEqual({
        kind: 'Terms',
        title: 'Terms of use',
        body: '## 1. Using Phronesis\n\nBe kind.',
        changeSummary: 'Clearer wording.',
      })
    );
  });

  it('publishes a policy without saying anyone must accept it', async () => {
    const published: unknown[] = [];
    fakeApi(routes(published));
    withConsole(<LegalPublishing />);

    await userEvent.click(await screen.findByRole('combobox', { name: /^Document/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Refund policy' }));
    expect(await screen.findByText(/It appears on the website straight away/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toHaveValue('Refund policy');
    await userEvent.type(screen.getByLabelText(/^Text/), 'When we return money.');
    await userEvent.click(screen.getByRole('button', { name: 'Publish version 1' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByText(/accept/)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publish' }));

    await waitFor(() =>
      expect(published[0]).toEqual({
        kind: 'Refunds',
        title: 'Refund policy',
        body: 'When we return money.',
        changeSummary: null,
      })
    );
  });

  it('previews the text as it will be shown', async () => {
    fakeApi(routes());
    withConsole(<LegalPublishing />);

    await screen.findByText('This will be version 2');
    await userEvent.click(screen.getByRole('tab', { name: 'Preview' }));

    expect(await screen.findByRole('heading', { name: '1. Using Phronesis' })).toBeInTheDocument();
  });

  it("shows the API's reason when nothing is published", async () => {
    fakeApi({
      ...routes(),
      '/api/v1/admin/legal-documents': ({ method }: { method: string }) =>
        method === 'POST'
          ? problem(400, 'common.validation_failed', 'Invalid.', {
              body: ['This is the same as the current version.'],
            })
          : json(200, []),
    });
    withConsole(<LegalPublishing />);

    await screen.findByText('This will be version 2');
    await userEvent.type(screen.getByLabelText(/What changed/), 'Nothing really.');
    await userEvent.click(screen.getByRole('button', { name: 'Publish version 2' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish' })
    );

    expect(await screen.findByText('This is the same as the current version.')).toBeInTheDocument();
  });
});
