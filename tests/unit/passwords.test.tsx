import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangePasswordCard } from '@/features/identity/change-password-card';
import { ForgotPasswordForm } from '@/features/identity/forgot-password-form';
import { ResetPasswordForm } from '@/features/identity/reset-password-form';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, problem, withApi } from './fake-api';

let searchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => '/',
}));

beforeEach(() => {
  searchParams = new URLSearchParams();
  tokenStore.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('forgot password', () => {
  it('never says whether the address has an account', async () => {
    const calls = fakeApi({ '/api/v1/auth/password/forgot': () => json(202) });
    const { container } = withApi(<ForgotPasswordForm />);
    await expectNoA11yViolations(container);

    await userEvent.type(screen.getByLabelText(/Email address/), 'achieng@example.co.ke');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText(/If/)).toHaveTextContent(
      'If achieng@example.co.ke has a Phronesis account, we have sent it a link'
    );
    expect(calls.find((c) => c.path === '/api/v1/auth/password/forgot')?.body).toEqual({
      email: 'achieng@example.co.ke',
    });
  });
});

describe('reset password', () => {
  const type = async (password: string, confirm = password) => {
    await userEvent.type(screen.getByLabelText(/^New password/), password);
    await userEvent.type(screen.getByLabelText(/Type it again/), confirm);
    await userEvent.click(screen.getByRole('button', { name: 'Set new password' }));
  };

  it('checks the two entries match before sending anything', async () => {
    searchParams = new URLSearchParams({ token: 't' });
    const calls = fakeApi({});
    withApi(<ResetPasswordForm />);

    await type('a brand new long sentence', 'a different long sentence');

    expect(await screen.findByText('The two passwords are different.')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it("shows the API's reason on the field and keeps the form", async () => {
    searchParams = new URLSearchParams({ token: 't' });
    fakeApi({
      '/api/v1/auth/password/reset': () =>
        problem(400, 'common.validation_failed', 'One or more fields are invalid.', {
          password: [
            'This password has appeared in a data breach on another website, so it is easy to guess. Please choose a different one.',
          ],
        }),
    });
    withApi(<ResetPasswordForm />);

    await type('breached password 123');

    expect(await screen.findByText(/appeared in a data breach/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^New password/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('sends the token with the new password and confirms everyone was signed out', async () => {
    searchParams = new URLSearchParams({ token: 'reset-token' });
    const calls = fakeApi({ '/api/v1/auth/password/reset': () => json(204) });
    withApi(<ResetPasswordForm />);

    await type('a brand new long sentence');

    expect(await screen.findByText(/signed out on every device/)).toBeInTheDocument();
    expect(calls[0]?.body).toEqual({ token: 'reset-token', password: 'a brand new long sentence' });
  });

  it('offers a new link when this one has expired', async () => {
    searchParams = new URLSearchParams({ token: 'old' });
    fakeApi({
      '/api/v1/auth/password/reset': () =>
        problem(
          422,
          'identity.verification_link_invalid',
          'This link has expired or has already been used.'
        ),
    });
    withApi(<ResetPasswordForm />);

    await type('a brand new long sentence');

    expect(await screen.findByText("This link can't be used")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });
});

describe('change password', () => {
  const fill = async (current: string, next: string) => {
    await userEvent.type(screen.getByLabelText(/Current password/), current);
    await userEvent.type(screen.getByLabelText(/^New password/), next);
    await userEvent.type(screen.getByLabelText(/Type the new password again/), next);
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
  };

  it('is accessible and marks a wrong current password on its field', async () => {
    tokenStore.set('token');
    fakeApi({
      '/api/v1/me/password': () =>
        problem(400, 'common.validation_failed', 'One or more fields are invalid.', {
          currentPassword: ['Your current password is incorrect.'],
        }),
    });
    const { container } = withApi(<ChangePasswordCard />);
    await expectNoA11yViolations(container);

    await fill('not my password', 'a brand new long sentence');

    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Current password/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('confirms the change and clears the form', async () => {
    tokenStore.set('token');
    const calls = fakeApi({ '/api/v1/me/password': () => json(204) });
    withApi(<ChangePasswordCard />);

    await fill('my first long password', 'a brand new long sentence');

    expect(await screen.findByText('Password changed')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/Current password/)).toHaveValue(''));
    expect(calls.find((c) => c.path === '/api/v1/me/password')?.body).toEqual({
      currentPassword: 'my first long password',
      newPassword: 'a brand new long sentence',
    });
  });
});
