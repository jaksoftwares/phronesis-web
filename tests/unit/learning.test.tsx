import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SubjectBrowser } from '@/features/learning/subject-browser';
import { SubjectOutlineView } from '@/features/learning/subject-outline';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN } from './fake-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/learn/subjects',
}));

beforeEach(() => tokenStore.set('token'));
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'l1', displayName: 'Amani Kamau', email: 'amani@example.co.ke' },
  roles: ['learner'],
  permissions: ['learner.profile'],
  surfaces: ['learn', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

function withSession(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session }}>{ui}</SessionProvider>
    </ApiProvider>
  );
}

const reference = {
  counties: [],
  levels: [{ code: 'junior_school', name: 'Junior School' }],
  grades: [
    {
      number: 7,
      name: 'Grade 7',
      level: 'junior_school',
      subjects: [
        { code: 'english', name: 'English' },
        { code: 'mathematics', name: 'Mathematics' },
      ],
    },
    {
      number: 8,
      name: 'Grade 8',
      level: 'junior_school',
      subjects: [{ code: 'mathematics', name: 'Mathematics' }],
    },
  ],
};

describe('the subject browser', () => {
  it("opens on the learner's grade with their subjects first", async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/learner-profile': () =>
        json(200, {
          id: 'x',
          admissionNumber: 'PH26-000001',
          dateOfBirth: '2013-01-01',
          grade: 7,
          countyCode: 47,
          subjects: ['mathematics'],
          status: 'Active',
          isMinor: true,
          needsGuardianConsent: false,
        }),
    });
    const { container } = withSession(<SubjectBrowser />);

    const yours = await screen.findByRole('region', { name: 'Your subjects' });
    expect(within(yours).getByRole('link', { name: 'Mathematics' })).toHaveAttribute(
      'href',
      '/learn/subjects/7/mathematics'
    );
    expect(
      within(screen.getByRole('region', { name: 'Other subjects in Grade 7' })).getByRole('link', {
        name: 'English',
      })
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('combobox', { name: /Grade/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Grade 8' }));
    expect(await screen.findByRole('region', { name: 'Subjects in Grade 8' })).toBeInTheDocument();
  });
});

describe("a subject's outline", () => {
  it('lists strands, sub-strands, what they build on and the outcomes', async () => {
    fakeApi({
      '/api/v1/curriculum/grades/8/subjects/mathematics': () =>
        json(200, {
          offeringId: 'o',
          grade: 8,
          gradeName: 'Grade 8',
          subjectCode: 'mathematics',
          subjectName: 'Mathematics',
          isOffered: true,
          source: 'KICD Grade 8 Mathematics Curriculum Design',
          strands: [
            {
              id: 's1',
              number: '1.0',
              name: 'Numbers',
              isArchived: false,
              subStrands: [
                {
                  id: 'ss1',
                  number: '1.1',
                  name: 'Integers',
                  lessons: 10,
                  isArchived: false,
                  prerequisites: [{ id: 'p', grade: 7, number: '1.1', name: 'Whole Numbers' }],
                  outcomes: [{ id: 'o1', text: 'add and subtract integers', isArchived: false }],
                },
              ],
            },
          ],
        }),
    });
    const { container } = withSession(<SubjectOutlineView grade={8} code="mathematics" />);

    expect(
      await screen.findByRole('heading', { name: 'Mathematics, Grade 8', level: 1 })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Based on the KICD Grade 8 Mathematics Curriculum Design.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('About 10 lessons · Builds on Grade 7 1.1 Whole Numbers')
    ).toBeInTheDocument();
    expect(screen.getByText('add and subtract integers')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });
});
