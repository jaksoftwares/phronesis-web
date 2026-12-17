import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuardianDetailsForm, LearnerDetailsForm } from '@/features/people/details-forms';
import { OnboardingGate } from '@/features/people/onboarding-gate';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, problem, withApi } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/account',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const reference = {
  counties: [
    { code: 22, name: 'Kiambu' },
    { code: 47, name: 'Nairobi City' },
  ],
  levels: [
    { code: 'junior_school', name: 'Junior School' },
    { code: 'senior_school', name: 'Senior School' },
  ],
  grades: [
    {
      number: 7,
      name: 'Grade 7',
      level: 'junior_school',
      subjects: [
        { code: 'english', name: 'English' },
        { code: 'integrated_science', name: 'Integrated Science' },
      ],
    },
    {
      number: 10,
      name: 'Grade 10',
      level: 'senior_school',
      subjects: [
        { code: 'english', name: 'English' },
        { code: 'chemistry', name: 'Chemistry' },
      ],
    },
  ],
};

async function choose(trigger: RegExp, option: string) {
  await userEvent.click(await screen.findByRole('combobox', { name: trigger }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('learner details', () => {
  it('shows the subjects of the chosen grade and saves the details', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/learner-profile': ({ body }) =>
        json(200, { id: 'l1', admissionNumber: 'PH26-000001', ...(body as object) }),
    });
    const onSaved = vi.fn();
    const { container } = withApi(
      <LearnerDetailsForm submitLabel="Save and continue" onSaved={onSaved} />
    );

    await userEvent.type(await screen.findByLabelText(/Date of birth/), '2013-05-04');
    await choose(/Grade/, 'Grade 7');
    expect(screen.queryByRole('checkbox', { name: 'Chemistry' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'English' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Integrated Science' }));
    await choose(/County/, 'Kiambu');
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls.find((c) => c.path === '/api/v1/me/learner-profile')?.body).toEqual({
      dateOfBirth: '2013-05-04',
      grade: 7,
      countyCode: 22,
      subjects: ['english', 'integrated_science'],
    });
  }, 15_000);

  it('keeps only subjects the new grade offers when the grade changes', async () => {
    fakeApi({ '/api/v1/reference': () => json(200, reference) });
    withApi(<LearnerDetailsForm submitLabel="Save" onSaved={vi.fn()} />);

    await choose(/Grade/, 'Grade 7');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'English' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Integrated Science' }));
    await choose(/Grade/, 'Grade 10');

    expect(screen.getByRole('checkbox', { name: 'English' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Chemistry' })).not.toBeChecked();
  });

  it('asks for what is missing before sending anything, and shows the API reason on the field', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/learner-profile': () =>
        problem(400, 'common.validation_failed', 'Invalid.', {
          dateOfBirth: ['Check the date of birth.'],
        }),
    });
    withApi(<LearnerDetailsForm submitLabel="Save" onSaved={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter your date of birth.')).toBeInTheDocument();
    expect(screen.getByText('Choose your county.')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/api/v1/me/learner-profile')).toBe(false);

    await userEvent.type(screen.getByLabelText(/Date of birth/), '2024-01-01');
    await choose(/Grade/, 'Grade 7');
    await userEvent.click(screen.getByRole('checkbox', { name: 'English' }));
    await choose(/County/, 'Nairobi City');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Check the date of birth.')).toBeInTheDocument();
  });
});

describe('guardian details', () => {
  it('saves the county and mobile number', async () => {
    const calls = fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/guardian-profile': () =>
        json(200, { countyCode: 47, phoneNumber: '+254712345678' }),
    });
    const onSaved = vi.fn();
    const { container } = withApi(
      <GuardianDetailsForm submitLabel="Save and continue" onSaved={onSaved} />
    );

    await choose(/County/, 'Nairobi City');
    await userEvent.type(screen.getByLabelText(/Mobile number/), '0712 345 678');
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls.find((c) => c.path === '/api/v1/me/guardian-profile')?.body).toEqual({
      countyCode: 47,
      phoneNumber: '0712 345 678',
    });
  });
});

describe('the onboarding gate', () => {
  it('lets the person sign out instead of giving details', async () => {
    fakeApi({ '/api/v1/reference': () => json(200, { counties: [], levels: [], grades: [] }) });
    withApi(<OnboardingGate needed={['guardian']} />);

    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });
});
