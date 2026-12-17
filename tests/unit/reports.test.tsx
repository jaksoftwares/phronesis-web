import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { Counties, Coverage, ServiceLevels } from '@/features/reports/national';
import { ReportFiles, ReportsIndex } from '@/features/reports/report-files';
import { ColumnChart } from '@/features/reports/report-parts';
import { ReportPage } from '@/features/reports/report-page';
import {
  kindFromSlug,
  periodName,
  rowName,
  scale,
  startOfYearSoFar,
  written,
} from '@/features/reports/reports';
import { StaffHome } from '@/features/staff/staff-home';
import { ApiProvider } from '@/lib/api/provider';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const replace = vi.fn();
let query = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query),
  usePathname: () => '/staff',
}));
let released = new Set(['classes', 'plans', 'support', 'exam-store', 'teacher-applications']);
vi.mock('@/features/platform/use-enabled-features', () => ({
  useEnabledFeatures: () => released,
}));

beforeEach(() => {
  query = '';
  released = new Set(['classes', 'plans', 'support', 'exam-store', 'teacher-applications']);
  replace.mockClear();
  tokenStore.set('token');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const session = (...permissions: string[]): Session => ({
  user: { id: 'me', displayName: 'Amina Ali', email: 'amina@phronesis.test' },
  roles: ['admin'],
  permissions,
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
});
const manager = session('reports.view', 'finance.reports', 'safeguarding.concerns');

function show(ui: ReactNode, as: Session = manager) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: as }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const figure = (key: string, name: string, value: number | null, more = {}) => ({
  key,
  name,
  unit: 'Count',
  now: false,
  note: null,
  value,
  previous: null,
  ...more,
});

const dashboard = {
  from: '2026-12-01',
  to: '2026-12-16',
  previousFrom: '2026-11-15',
  previousTo: '2026-11-30',
  asOf: '2026-12-16T08:00:00Z',
  includesMoney: true,
  sections: [
    {
      key: 'learners',
      name: 'Learners',
      report: 'Learners',
      figures: [
        figure('paying', 'Active paying learners', 1240, { now: true }),
        figure('joined', 'Joined', 30, { previous: 12 }),
      ],
    },
    {
      key: 'payments',
      name: 'Revenue',
      report: 'Payments',
      figures: [figure('net', 'Revenue', 50_000, { unit: 'Money', previous: 42_000.5 })],
    },
    { key: 'classes', name: 'Classes and attendance', report: 'Classes', figures: [] },
    {
      key: 'concerns',
      name: 'Concerns and support',
      report: null,
      figures: [
        figure('openConcerns', 'Open concerns', 2, { now: true }),
        figure('openRequests', 'Open help requests', 4, { now: true }),
      ],
    },
  ],
};

const report = {
  kind: 'Learners',
  from: '2026-11-01',
  to: '2026-12-16',
  groupBy: 'Month',
  asOf: '2026-12-16T08:00:00Z',
  figures: [figure('joined', 'Joined', 30, { note: 'New accounts' })],
  periods: {
    key: 'periods',
    name: 'Over time',
    columns: [
      { key: 'joined', name: 'Joined', unit: 'Count' },
      { key: 'learning', name: 'Learning', unit: 'Count' },
    ],
    rows: [
      { key: '2026-11-01', name: '2026-11-01', values: [10, 3] },
      { key: '2026-12-01', name: '2026-12-01', values: [20, 0] },
    ],
  },
  breakdowns: [
    {
      key: 'types',
      name: 'By type',
      columns: [{ key: 'live', name: 'Live', unit: 'Count' }],
      rows: [{ key: 'PastPaper', name: 'PastPaper', values: [7] }],
    },
  ],
};

const reference = {
  counties: [{ code: 47, name: 'Nairobi' }],
  levels: [],
  grades: [
    { number: 7, name: 'Grade 7', level: 'JSS', subjects: [{ code: 'MAT', name: 'Mathematics' }] },
    { number: 8, name: 'Grade 8', level: 'JSS', subjects: [{ code: 'MAT', name: 'Mathematics' }] },
  ],
};

describe('writing figures', () => {
  it('writes each unit the way people read it', () => {
    expect(written(1240, 'Count')).toBe('1,240');
    expect(written('42000.5', 'Money')).toBe('KES 42,000.50');
    expect(written(87.5, 'Percent')).toBe('87.5%');
    expect(written(1, 'Days')).toBe('1 day');
    expect(written(4.5, 'Rating')).toBe('4.5 out of 5');
    expect(written(null, 'Percent')).toBe('–');
    expect(periodName('2026-11-23', 'Week')).toBe('Week from Mon 23 Nov 2026');
    expect(rowName({ key: 'PastPaper', name: 'PastPaper' })).toBe('Past paper');
    expect(rowName({ key: 'MAT', name: 'Mathematics' })).toBe('Mathematics');
    expect(rowName({ key: 'MAT', name: 'MAT' })).toBe('MAT');
    expect(kindFromSlug('payments')).toBe('Payments');
    expect(kindFromSlug('constructor')).toBeUndefined();
  });

  it('marks the axis at round numbers that take in losses, and never splits a count', () => {
    expect(scale([3], 'Count')).toEqual([0, 1, 2, 3]);
    expect(scale([], 'Count')).toEqual([0, 1]);
    const money = scale([-300, 900], 'Money');
    expect(money[0]).toBeLessThanOrEqual(-300);
    expect(money).toContain(0);
    expect(money.at(-1)).toBeGreaterThanOrEqual(900);
  });

  it('starts a report twelve months back, also across a new year', () => {
    vi.useFakeTimers({ now: new Date('2026-12-16T08:00:00Z'), toFake: ['Date'] });
    expect(startOfYearSoFar()).toBe('2026-01-01');
    vi.setSystemTime(new Date('2027-01-31T08:00:00Z'));
    expect(startOfYearSoFar()).toBe('2026-02-01');
  });
});

describe('the dashboard', () => {
  it('opens the console for managers, beside the period before', async () => {
    const calls = fakeApi({ '/api/v1/reports/dashboard': () => json(200, dashboard) });
    const { container } = show(<StaffHome />);
    expect(await screen.findByText('Active paying learners now')).toBeInTheDocument();
    expect(screen.getByText('1,240')).toBeInTheDocument();
    expect(screen.getByText('12 in the period before')).toBeInTheDocument();
    expect(screen.getByText('KES 50,000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See concerns' })).toBeInTheDocument();
    const from = calls[0]!.query.get('from');
    expect(screen.getByRole('link', { name: 'Revenue report' }).getAttribute('href')).toContain(
      `/staff/reports/payments?from=${from}`
    );
    expect(replace).not.toHaveBeenCalled();
    await expectNoA11yViolations(container);
  });

  it('leaves out modules that aren’t released', async () => {
    released = new Set();
    fakeApi({ '/api/v1/reports/dashboard': () => json(200, dashboard) });
    show(<StaffHome />);
    expect(await screen.findByText('Open concerns now')).toBeInTheDocument();
    expect(screen.queryByText('Open help requests now')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Classes and attendance' })).toBeNull();
  });

  it('takes anyone else to the first page they may use', async () => {
    fakeApi({});
    show(<StaffHome />, session('users.view'));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/staff/users'));
  });
});

describe('a report', () => {
  const PATH = '/api/v1/reports/learners';

  it('shows its figures, a chart of one measure, and the same as a table', async () => {
    const calls = fakeApi({
      [PATH]: () => json(200, report),
      '/api/v1/reference': () => json(200, reference),
    });
    const user = userEvent.setup();
    const { container } = show(<ReportPage kind="Learners" />);
    expect(await screen.findByRole('img', { name: /Joined, month by month/ })).toBeInTheDocument();
    expect(screen.getByText('Past paper')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Over time', hidden: true });
    expect(within(table).getByText('Nov 2026')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole('combobox', { name: 'Show' }));
    await user.click(await screen.findByRole('option', { name: 'Learning' }));
    expect(await screen.findByRole('img', { name: /Learning, month by month/ })).toBeVisible();

    await user.click(screen.getByRole('combobox', { name: 'Grade' }));
    await user.click(await screen.findByRole('option', { name: 'Grade 8' }));
    await waitFor(() =>
      expect(
        calls
          .filter((c) => c.path === PATH)
          .at(-1)!
          .query.get('grade')
      ).toBe('8')
    );
  });

  it('names the period pointed at', () => {
    render(
      <ColumnChart
        title="Joined"
        rows={report.periods.rows}
        column={0}
        unit="Count"
        grouping="Month"
      />
    );
    fireEvent.pointerEnter(screen.getAllByTestId('period')[1]!);
    expect(screen.getByText('20', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getAllByText('Dec 2026')).toHaveLength(2);
  });

  it('keeps the dashboard’s period, and offers to make a file too large to wait for', async () => {
    query = 'from=2026-12-01&to=2026-12-16';
    const calls = fakeApi({
      [PATH]: () => json(200, { ...report, groupBy: 'Day' }),
      '/api/v1/reference': () => json(200, reference),
      [`${PATH}/csv`]: () => problem(409, 'reports.too_large', 'Too many rows.'),
      '/api/v1/reports/exports': () => json(202, {}),
    });
    const user = userEvent.setup();
    show(<ReportPage kind="Learners" />);
    await user.click(await screen.findByRole('button', { name: 'Download rows (CSV)' }));
    await user.click(await screen.findByRole('button', { name: 'Make the file' }));
    expect(await screen.findByText(/We’re making the file/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      kind: 'Learners',
      from: '2026-12-01',
      to: '2026-12-16',
      grade: null,
      subject: null,
      plan: null,
    });
    expect(screen.queryByRole('button', { name: 'Make the file' })).toBeNull();
  });

  it('says what is wrong with the dates', async () => {
    fakeApi({
      [PATH]: () =>
        problem(400, 'validation', 'Check the details.', { to: ['Choose up to a year.'] }),
      '/api/v1/reference': () => json(200, reference),
    });
    show(<ReportPage kind="Learners" />);
    expect(await screen.findByText('Choose up to a year.')).toBeInTheDocument();
  });
});

describe('report pages', () => {
  it('lists revenue only for people who may see money', () => {
    fakeApi({});
    const first = show(<ReportsIndex />);
    expect(screen.getByRole('link', { name: 'Revenue' })).toBeInTheDocument();
    first.unmount();
    show(<ReportsIndex />, session('reports.view'));
    expect(screen.queryByRole('link', { name: 'Revenue' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Learners' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Assessments' })).toBeNull();
  });

  it('offers a file once it is ready', async () => {
    const file = {
      id: 'e1',
      kind: 'Learners',
      from: '2026-01-01',
      to: '2026-12-16',
      grade: 7,
      subject: 'MAT',
      plan: null,
      status: 'Ready',
      requestedAt: '2026-12-16T08:00:00Z',
      finishedAt: '2026-12-16T08:01:00Z',
      rows: 8200,
      sizeBytes: 512_000,
      expiresAt: '2026-12-23T08:01:00Z',
      failureReason: null,
      fileName: 'Phronesis learners.csv',
    };
    fakeApi({
      '/api/v1/reports/exports': () =>
        json(200, [file, { ...file, id: 'e2', status: 'Expired', sizeBytes: null }]),
      '/api/v1/reference': () => json(200, reference),
    });
    const { container } = show(<ReportFiles />);
    expect(await screen.findAllByText(/Grade 7 · Mathematics/)).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /^Download/ })).toHaveLength(1);
    expect(screen.getByText('Download (500 KB)')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('sorts counties, and drops columns of unreleased modules with their totals', async () => {
    released = new Set();
    fakeApi({
      '/api/v1/reports/counties': () =>
        json(200, {
          from: '2026-12-01',
          to: '2026-12-16',
          asOf: '2026-12-16T08:00:00Z',
          includesMoney: true,
          totals: [12, 99, 5],
          counties: {
            key: 'counties',
            name: 'By county',
            columns: [
              { key: 'learners', name: 'Active learners', unit: 'Count' },
              { key: 'copies', name: 'Papers sold', unit: 'Count' },
              { key: 'teachers', name: 'Active teachers', unit: 'Count' },
            ],
            rows: [
              { key: '1', name: 'Mombasa', values: [10, 50, 1] },
              { key: '47', name: 'Kisumu', values: [2, 49, 4] },
            ],
          },
        }),
    });
    const user = userEvent.setup();
    const { container } = show(<Counties />);
    const names = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0]!.textContent);
    expect(await screen.findByText('Mombasa')).toBeInTheDocument();
    expect(names()).toEqual(['Kisumu', 'Mombasa']);
    expect(screen.queryByText('Papers sold')).toBeNull();
    expect(screen.queryByText('99')).toBeNull();
    expect(screen.getByText('5')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Active teachers' }));
    expect(names()).toEqual(['Mombasa', 'Kisumu']);
    await user.click(screen.getByRole('button', { name: 'Active teachers' }));
    expect(names()).toEqual(['Kisumu', 'Mombasa']);
    await expectNoA11yViolations(container);
  });

  it('shows where a subject has no teacher, county by county', async () => {
    fakeApi({
      '/api/v1/reference': () => json(200, reference),
      '/api/v1/reports/coverage': () =>
        json(200, {
          asOf: '2026-12-16T08:00:00Z',
          grade: null,
          countyCode: null,
          subjects: [
            {
              code: 'MAT',
              name: 'Mathematics',
              learners: 9,
              teachers: 0,
              learnersPerTeacher: null,
              countiesWithoutTeacher: 1,
            },
          ],
          cells: [
            { countyCode: 47, county: 'Nairobi', subjectCode: 'MAT', learners: 9, teachers: 0 },
          ],
        }),
    });
    const user = userEvent.setup();
    const { container } = show(<Coverage />);
    expect(await screen.findByText('No teacher')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mathematics by county' }));
    expect(
      within(screen.getByRole('table', { name: 'Mathematics by county' })).getByText('Nairobi')
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('gives service levels in working hours', async () => {
    released = new Set();
    const level = {
      key: 'payments',
      name: 'Checking payments',
      target: '4 working hours',
      finished: 8,
      onTimePercent: 87.5,
      medianHours: 1,
      slowestTenthHours: 5.5,
      waiting: 3,
      overdue: 2,
      longestWaitHours: null,
    };
    fakeApi({
      '/api/v1/reports/service-levels': () =>
        json(200, {
          from: '2026-12-01',
          to: '2026-12-16',
          asOf: '2026-12-16T08:00:00Z',
          levels: [level, { ...level, key: 'supportReply', name: 'First reply to help requests' }],
        }),
    });
    const { container } = show(<ServiceLevels />);
    expect(await screen.findByText('87.5%')).toBeInTheDocument();
    expect(screen.getByText('1 hour')).toBeInTheDocument();
    expect(screen.getByText('5.5 hours')).toBeInTheDocument();
    expect(screen.queryByText('First reply to help requests')).toBeNull();
    await expectNoA11yViolations(container);
  });
});
