import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { ApplicationOverview } from '@/features/teaching/application-overview';
import { DetailsStep } from '@/features/teaching/details-step';
import { DocumentsStep } from '@/features/teaching/documents-step';
import { SubjectsStep } from '@/features/teaching/subjects-step';
import { SubmitStep } from '@/features/teaching/submit-step';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teach',
}));

beforeEach(() => {
  tokenStore.set('token');
  push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const session: Session = {
  user: { id: 'me', displayName: 'Achieng Otieno', email: 'achieng@example.co.ke' },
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

const reference = {
  counties: [
    { code: 42, name: 'Kisumu' },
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
        { code: 'mathematics', name: 'Mathematics' },
      ],
    },
    {
      number: 8,
      name: 'Grade 8',
      level: 'junior_school',
      subjects: [{ code: 'english', name: 'English' }],
    },
    {
      number: 10,
      name: 'Grade 10',
      level: 'senior_school',
      subjects: [
        { code: 'mathematics', name: 'Mathematics' },
        { code: 'chemistry', name: 'Chemistry' },
      ],
    },
  ],
};

const notStarted = {
  started: false,
  status: 'Draft',
  isEditable: true,
  canSubmit: false,
  submittedAt: null,
  teacherStatus: 'Applicant',
  details: null,
  competences: [],
  documents: [] as unknown[],
  requiredDocuments: [] as { type: string; provided: boolean }[],
  history: [],
};

const details = {
  dateOfBirth: '1990-05-02',
  countyCode: 42,
  phoneNumber: '+254712345678',
  bio: 'I have taught Mathematics in Kisumu secondary schools for eight years.',
  yearsOfExperience: 8,
  tscNumber: '123456',
  qualifications: [
    { title: 'BEd (Science)', institution: 'Maseno University', yearCompleted: 2015 },
  ],
};

describe('Teacher Arena: application overview', () => {
  it('invites a new applicant to start, and is accessible', async () => {
    fakeApi({
      '/api/v1/me/teacher-application': () => json(200, notStarted),
      '/api/v1/reference': () => json(200, reference),
    });
    const { container } = withSession(<ApplicationOverview />);

    expect(await screen.findByRole('link', { name: /Start your application/ })).toHaveAttribute(
      'href',
      '/teach/application/details'
    );
    expect(screen.getByText('Draft')).toBeInTheDocument();
    const steps = within(screen.getByRole('list', { name: 'Application steps' })).getAllByRole(
      'listitem'
    );
    expect(steps).toHaveLength(4);
    expect(steps[0]).toHaveTextContent('Your details (to do)');
    await expectNoA11yViolations(container);
  });

  it("shows the reviewer's request, the steps done and the history", async () => {
    fakeApi({
      '/api/v1/me/teacher-application': () =>
        json(200, {
          ...notStarted,
          started: true,
          status: 'ChangesRequested',
          details,
          competences: [
            { grade: 7, subjectCode: 'mathematics' },
            { grade: 10, subjectCode: 'chemistry' },
          ],
          history: [
            { status: 'Draft', at: '2026-11-28T07:00:00Z', byYou: true, note: null },
            { status: 'Submitted', at: '2026-11-29T07:00:00Z', byYou: true, note: null },
            { status: 'UnderReview', at: '2026-11-30T07:00:00Z', byYou: false, note: null },
            {
              status: 'ChangesRequested',
              at: '2026-11-30T09:00:00Z',
              byYou: false,
              note: 'Upload a clearer copy of your ID.',
            },
          ],
        }),
      '/api/v1/reference': () => json(200, reference),
    });
    withSession(<ApplicationOverview />);

    expect(await screen.findByText('What our reviewer asked you to change')).toBeInTheDocument();
    expect(screen.getAllByText('Upload a clearer copy of your ID.')).toHaveLength(2);
    expect(
      await screen.findByText(/Kisumu · 8 years of teaching · BEd \(Science\)/)
    ).toBeInTheDocument();
    expect(screen.getByText('Grade 10:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change your details' })).toBeInTheDocument();
    const history = within(screen.getByRole('list', { name: 'Application history' })).getAllByRole(
      'listitem'
    );
    expect(history[0]).toHaveTextContent('Changes requested');
    expect(history[0]).toHaveTextContent('by our reviewer');
    expect(history.at(-1)).toHaveTextContent('Started');
  });

  it('offers no changes while the application is with the reviewers', async () => {
    fakeApi({
      '/api/v1/me/teacher-application': () =>
        json(200, {
          ...notStarted,
          started: true,
          status: 'UnderReview',
          isEditable: false,
          details,
        }),
      '/api/v1/reference': () => json(200, reference),
    });
    withSession(<ApplicationOverview />);

    expect(await screen.findByText('Under review')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Change|Fill in|Continue/ })).not.toBeInTheDocument();
  });
});

describe('Teacher Arena: details step', () => {
  it('checks the form, then saves and moves on to the subjects', async () => {
    const calls = fakeApi({
      '/api/v1/me/teacher-application': () => json(200, notStarted),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/teacher-application/details': () => json(200, { ...notStarted, details }),
    });
    const { container } = withSession(<DetailsStep />);

    await userEvent.click(await screen.findByRole('button', { name: 'Save and continue' }));
    expect(screen.getByText('Enter your date of birth.')).toBeInTheDocument();
    expect(screen.getByText(/Write at least 50 characters/)).toBeInTheDocument();
    expect(screen.getByText('Enter the qualification.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/details'))).toBe(false);
    await expectNoA11yViolations(container);

    await userEvent.type(screen.getByLabelText(/Date of birth/), '1990-05-02');
    await userEvent.click(screen.getByRole('combobox', { name: /County/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Kisumu' }));
    await userEvent.type(screen.getByLabelText(/Mobile number/), '0712 345 678');
    await userEvent.type(screen.getByLabelText(/Years of teaching experience/), '8');
    // Pasted, not typed: typing a long text key by key makes the test slow under a full parallel run.
    await userEvent.click(screen.getByLabelText(/Introduce yourself/));
    await userEvent.paste(details.bio);
    await userEvent.type(screen.getByRole('textbox', { name: /^Qualification/ }), 'BEd (Science)');
    await userEvent.type(screen.getByLabelText(/Where you studied/), 'Maseno University');
    await userEvent.type(screen.getByLabelText(/Year completed/), '2015');
    await userEvent.click(screen.getByRole('button', { name: 'Add another qualification' }));
    expect(screen.getByRole('button', { name: 'Remove qualification 2' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove qualification 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/details'))?.body).toEqual({
        dateOfBirth: '1990-05-02',
        countyCode: 42,
        phoneNumber: '0712 345 678',
        bio: details.bio,
        yearsOfExperience: 8,
        tscNumber: null,
        qualifications: [
          { title: 'BEd (Science)', institution: 'Maseno University', yearCompleted: 2015 },
        ],
      })
    );
    expect(push).toHaveBeenCalledWith('/teach/application/subjects');
  }, 20_000);

  it('hands the saved details straight to the next step, without waiting for a reload', async () => {
    fakeApi({
      // The API's GET keeps answering "not started": only the save's answer can update the next step.
      '/api/v1/me/teacher-application': () => json(200, notStarted),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/teacher-application/details': () =>
        json(200, { ...notStarted, started: true, details }),
    });
    withSession(
      <>
        <DetailsStep />
        <SubjectsStep />
      </>
    );
    expect(await screen.findByText('Your details come first')).toBeInTheDocument();

    await userEvent.type(await screen.findByLabelText(/Date of birth/), '1990-05-02');
    await userEvent.click(screen.getByRole('combobox', { name: /County/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Kisumu' }));
    await userEvent.type(screen.getByLabelText(/Mobile number/), '0712 345 678');
    await userEvent.type(screen.getByLabelText(/Years of teaching experience/), '8');
    // Pasted, not typed: typing a long text key by key makes the test slow under a full parallel run.
    await userEvent.click(screen.getByLabelText(/Introduce yourself/));
    await userEvent.paste(details.bio);
    await userEvent.type(screen.getByRole('textbox', { name: /^Qualification/ }), 'BEd');
    await userEvent.type(screen.getByLabelText(/Where you studied/), 'Maseno University');
    await userEvent.type(screen.getByLabelText(/Year completed/), '2015');
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    expect(await screen.findByRole('checkbox', { name: 'English, Grade 7' })).toBeInTheDocument();
    expect(screen.queryByText('Your details come first')).not.toBeInTheDocument();
  }, 20_000);

  it("shows the API's reasons next to the fields", async () => {
    fakeApi({
      '/api/v1/me/teacher-application': () => json(200, { ...notStarted, started: true, details }),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/teacher-application/details': () =>
        problem(400, 'common.validation_failed', 'Invalid.', {
          dateOfBirth: ['Check the date of birth. Teachers must be at least 18.'],
        }),
    });
    withSession(<DetailsStep />);

    await userEvent.click(await screen.findByRole('button', { name: 'Save and continue' }));
    expect(
      await screen.findByText('Check the date of birth. Teachers must be at least 18.')
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe('Teacher Arena: subjects step', () => {
  it('sends each ticked grade and subject', async () => {
    const calls = fakeApi({
      '/api/v1/me/teacher-application': () =>
        json(200, {
          ...notStarted,
          started: true,
          details,
          competences: [{ grade: 7, subjectCode: 'english' }],
        }),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/teacher-application/competences': () => json(200, notStarted),
    });
    const { container } = withSession(<SubjectsStep />);

    expect(await screen.findByRole('checkbox', { name: 'English, Grade 7' })).toBeChecked();
    expect(screen.getByText('Not offered in Grade 8')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'English, Grade 7' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Chemistry, Grade 10' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mathematics, Grade 7' }));
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/competences'))?.body).toEqual({
        competences: [
          { grade: 10, subjectCode: 'chemistry' },
          { grade: 7, subjectCode: 'mathematics' },
        ],
      })
    );
    expect(push).toHaveBeenCalledWith('/teach/application/documents');
  });

  it('asks for the details first', async () => {
    fakeApi({
      '/api/v1/me/teacher-application': () => json(200, notStarted),
      '/api/v1/reference': () => json(200, reference),
    });
    withSession(<SubjectsStep />);

    expect(await screen.findByText('Your details come first')).toBeInTheDocument();
  });
});

const required = (provided: Record<string, boolean>) =>
  ['NationalId', 'Certificate', 'GoodConduct'].map((type) => ({
    type,
    provided: provided[type] ?? false,
  }));

const ready = {
  ...notStarted,
  started: true,
  details,
  competences: [{ grade: 7, subjectCode: 'mathematics' }],
};

describe('Teacher Arena: documents step', () => {
  it('lists what is needed, uploads a file as a form and shows why a document was turned down', async () => {
    const calls = fakeApi({
      '/api/v1/me/teacher-application': () =>
        json(200, {
          ...ready,
          status: 'ChangesRequested',
          requiredDocuments: required({ Certificate: true, GoodConduct: true }),
          documents: [
            {
              id: 'd1',
              type: 'NationalId',
              fileName: 'blurry-id.jpg',
              contentType: 'image/jpeg',
              sizeBytes: 250_000,
              uploadedAt: '2026-11-28T07:00:00Z',
              status: 'Rejected',
              reviewNote: 'The photo is unreadable.',
            },
          ],
        }),
      '/api/v1/me/teacher-application/documents': () =>
        json(200, { ...ready, requiredDocuments: required({ NationalId: true }) }),
    });
    const { container } = withSession(<DocumentsStep />);

    const needed = await screen.findByRole('list', { name: 'Required documents' });
    expect(within(needed).getByText(/National ID or passport/)).toHaveTextContent('(still needed)');
    expect(screen.getByText('Not accepted')).toBeInTheDocument();
    expect(screen.getByText(/The photo is unreadable\./)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    const file = new File(['%PDF-1.7'], 'national-id.pdf', { type: 'application/pdf' });
    await userEvent.upload(container.querySelector('input[type="file"]')!, file);
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/documents') && c.method === 'POST')).toBeDefined()
    );
    expect(calls.find((c) => c.path.endsWith('/documents'))!.body).toEqual({ multipart: true });
    expect(await screen.findByText('national-id.pdf uploaded.')).toBeInTheDocument();
  });

  it("refuses a file type the server won't take before uploading", async () => {
    const calls = fakeApi({
      '/api/v1/me/teacher-application': () =>
        json(200, { ...ready, requiredDocuments: required({}) }),
    });
    const { container } = withSession(<DocumentsStep />);
    await screen.findByRole('list', { name: 'Required documents' });

    const exe = new File(['MZ'], 'setup.exe', { type: 'application/octet-stream' });
    await userEvent.upload(container.querySelector('input[type="file"]')!, exe, {
      applyAccept: false,
    });

    expect(await screen.findByText(/Choose a PDF, JPG, JPEG, PNG file/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

describe('Teacher Arena: review and submit', () => {
  it('says what is missing and offers no submit button until the application is complete', async () => {
    fakeApi({
      '/api/v1/me/teacher-application': () =>
        json(200, { ...ready, requiredDocuments: required({ NationalId: true }) }),
      '/api/v1/reference': () => json(200, reference),
    });
    withSession(<SubmitStep />);

    expect(await screen.findByText("Your application isn't complete yet")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Certificate of good conduct' })).toHaveAttribute(
      'href',
      '/teach/application/documents'
    );
    expect(screen.queryByRole('button', { name: /Submit/ })).not.toBeInTheDocument();
  });

  it('needs the declaration, then sends the application', async () => {
    const calls = fakeApi({
      '/api/v1/me/teacher-application': () =>
        json(200, {
          ...ready,
          canSubmit: true,
          requiredDocuments: required({ NationalId: true, Certificate: true, GoodConduct: true }),
        }),
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/me/teacher-application/submit': () =>
        json(200, { ...ready, status: 'Submitted', isEditable: false }),
    });
    const { container } = withSession(<SubmitStep />);

    await userEvent.click(await screen.findByRole('button', { name: 'Submit your application' }));
    expect(
      screen.getByText('Tick the box to confirm your application is true and your own.')
    ).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/submit'))).toBe(false);
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('checkbox', { name: /I confirm that the information/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Submit your application' }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/submit'))?.body).toEqual({ declaration: true })
    );
    expect(push).toHaveBeenCalledWith('/teach');
  });
});
