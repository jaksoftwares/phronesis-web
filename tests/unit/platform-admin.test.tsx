import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toast';
import { actionName, recordName, recordPage, valueText, words } from '@/features/audit/audit';
import { AuditEntryPage, AuditLog } from '@/features/audit/audit-log';
import { HistoryButton } from '@/features/audit/history';
import { MaintenanceNotice } from '@/features/platform/maintenance-notice';
import { MaintenanceReminder } from '@/features/platform/maintenance-reminder';
import { NoticeEditor, NoticeWording } from '@/features/settings/notice-wording';
import { OrganisationSettings, PlatformSettings } from '@/features/settings/platform-settings';
import { FeatureFlags, MaintenancePage, RetentionPage } from '@/features/settings/platform-state';
import type { ApiError } from '@/lib/api/errors';
import { ApiProvider, useApi } from '@/lib/api/provider';
import { STAFF_SECTIONS } from '@/lib/staff-sections';
import type { Session } from '@/lib/session/permissions';
import type * as SessionModule from '@/lib/session/session-provider';
import { SessionProvider } from '@/lib/session/session-provider';
import { tokenStore } from '@/lib/session/token-store';
import { expectNoA11yViolations } from '../axe';
import { fakeApi, json, ORIGIN, problem } from './fake-api';

const replace = vi.fn();
const signOut = vi.fn();
let query = '';
let pathname = '/staff';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query),
  usePathname: () => pathname,
}));
vi.mock('@/lib/session/session-provider', async (original) => ({
  ...(await original<typeof SessionModule>()),
  useSessionActions: () => ({ signOut }),
}));

beforeEach(() => {
  query = '';
  pathname = '/staff';
  replace.mockClear();
  signOut.mockClear();
  tokenStore.set('token');
});
afterEach(() => vi.unstubAllGlobals());

const session = (...permissions: string[]): Session => ({
  user: { id: 'me', displayName: 'Amina Ali', email: 'amina@phronesis.test' },
  roles: ['super_admin'],
  permissions,
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: true, staffAccessNeedsSetUp: false },
});

function show(ui: ReactNode, ...permissions: string[]) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionProvider value={{ status: 'authenticated', session: session(...permissions) }}>
        {ui}
        <Toaster />
      </SessionProvider>
    </ApiProvider>
  );
}

const ACTOR = '11111111-1111-4111-8111-111111111111';
const ORDER = '22222222-2222-4222-8222-222222222222';
const entry = {
  id: '33333333-3333-4333-8333-333333333333',
  occurredAt: '2026-12-15T09:30:00Z',
  actorId: ACTOR,
  actorName: 'Brian Otieno',
  action: 'payments.confirm',
  targetType: 'Order',
  targetId: ORDER,
  targetName: null,
  changes: [{ field: 'confirmedAmount', before: null, after: '1500.5' }],
};
const paged = (data: unknown[], totalPages = 1) => ({
  data,
  meta: { pagination: { page: 1, size: 25, totalItems: data.length, totalPages } },
});
const FILTERS = '/api/v1/admin/audit-logs/filters';
const LOG = '/api/v1/admin/audit-logs';

describe('audit words', () => {
  it('puts actions, records and fields in plain words, also ones added later', () => {
    expect(actionName('payments.confirm')).toBe('Payment confirmed');
    expect(actionName('classes.booking_cancel')).toBe('Booking cancelled');
    expect(actionName('teachers.standing_change')).toBe('Teacher suspended, reinstated or revoked');
    expect(actionName('library.shelf_create')).toBe('Shelf created');
    expect(actionName('library.shelf_polish')).toBe('Library: shelf polish');
    expect(recordName('SupportTicket')).toBe('Support request');
    expect(recordName('NewThing')).toBe('New thing');
    expect(words('expectedEnd')).toBe('Expected end');
  });

  it('writes recorded values as people read them', () => {
    expect(valueText(null)).toBe('Nothing');
    expect(valueText('true')).toBe('Yes');
    expect(valueText('[]')).toBe('None');
    expect(valueText('["Mathematics","Physics"]')).toBe('Mathematics\nPhysics');
    expect(valueText('[{"grade":9,"isOpen":false}]')).toBe('Grade: 9; Is open: No');
    expect(valueText('2026-12-15T09:30:00Z')).toBe('Tue 15 Dec 2026, 12:30 pm EAT');
    expect(valueText('2026-12-15')).toBe('Tue 15 Dec 2026');
    expect(valueText('[not json')).toBe('[not json');
  });

  it('links a record only for those who may open it', () => {
    expect(recordPage('Order', ORDER, () => true)).toBe(`/staff/orders/${ORDER}`);
    expect(recordPage('Order', ORDER, () => false)).toBeNull();
    expect(recordPage('FeatureFlag', 'classes', () => true)).toBeNull();
  });
});

describe('audit trail', () => {
  const filters = () =>
    json(200, {
      areas: ['payments', 'classes'],
      actions: ['payments.confirm', 'classes.booking_cancel'],
      targetTypes: ['Order'],
    });

  it('searches by what the address says and keeps the filters there', async () => {
    query = `actor=${ACTOR}&page=2`;
    const calls = fakeApi({ [FILTERS]: filters, [LOG]: () => json(200, paged([entry])) });
    const { container } = show(<AuditLog />, 'audit.view', 'orders.view');

    expect(await screen.findByRole('link', { name: 'Payment confirmed' })).toHaveAttribute(
      'href',
      `/staff/audit/${entry.id}`
    );
    const sent = calls.find((c) => c.path === LOG)!.query;
    expect(sent.get('actorId')).toBe(ACTOR);
    expect(sent.get('page')).toBe('2');
    expect(screen.getByText(/Everything Brian Otieno did/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Order' })).toHaveAttribute(
      'href',
      `/staff/orders/${ORDER}`
    );
    // Without users.view the person's page isn't offered.
    expect(screen.queryByRole('link', { name: 'Brian Otieno' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    expect(replace).toHaveBeenLastCalledWith(`/staff/audit?actor=${ACTOR}&from=2026-12-01`, {
      scroll: false,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/staff/audit');
    await expectNoA11yViolations(container);
  });

  it('leaves out a person that is not an id, and shows what is wrong with the dates', async () => {
    query = 'actor=nonsense&from=2026-12-10&to=2026-12-01';
    const calls = fakeApi({
      [FILTERS]: filters,
      [LOG]: () =>
        problem(400, 'common.validation', 'Invalid', {
          to: ["The last day can't be before the first."],
        }),
    });
    show(<AuditLog />, 'audit.view');
    expect(await screen.findByText("The last day can't be before the first.")).toBeInTheDocument();
    expect(calls.find((c) => c.path === LOG)!.query.get('actorId')).toBeNull();
  });

  it('shows one entry with what changed and where it was done from', async () => {
    fakeApi({
      [`${LOG}/${entry.id}`]: () =>
        json(200, {
          entry: {
            ...entry,
            changes: [{ field: 'isOpen', before: 'true', after: 'false' }, ...entry.changes],
          },
          actorEmail: 'brian@phronesis.test',
          ipAddress: '41.90.0.1',
          correlationId: 'abc-123',
        }),
    });
    const { container } = show(<AuditEntryPage id={entry.id} />, 'audit.view', 'users.view');
    expect(await screen.findByRole('heading', { name: 'Payment confirmed' })).toBeInTheDocument();
    expect(screen.getByText('41.90.0.1')).toBeInTheDocument();
    expect(screen.getByText('Is open').nextElementSibling).toHaveTextContent(
      /Before: Yes\s*After: No/
    );
    expect(screen.getByRole('link', { name: 'Everything about this record' })).toHaveAttribute(
      'href',
      `/staff/audit?type=Order&record=${ORDER}`
    );
    await expectNoA11yViolations(container);
  });

  it('opens the history of one record, only for those who may see it', async () => {
    const path = `/api/v1/admin/payments/${ORDER}/audit`;
    const calls = fakeApi({ [path]: () => json(200, paged([{ ...entry, actorId: null }])) });
    const button = <HistoryButton kind="payment" id={ORDER} name="payment QWE123" />;
    const hidden = show(button);
    expect(screen.queryByRole('button', { name: 'History of payment QWE123' })).toBeNull();
    hidden.unmount();

    show(button, 'audit.payments');
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'History of payment QWE123' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Payment confirmed')).toBeInTheDocument();
    expect(within(dialog).getByText(/automatic/)).toBeInTheDocument();
    expect(calls.map((c) => c.path)).toEqual([path]);
  });
});

const changed = { changedAt: null, changedBy: null };

describe('settings', () => {
  const PATH = '/api/v1/admin/settings';
  const setting = {
    key: 'payments.invoice_days',
    group: 'Payments',
    name: 'Time to pay an invoice',
    description: 'How long an invoice stays open.',
    unit: 'days',
    value: 3,
    default: 3,
    min: 1,
    max: 30,
    isDefault: true,
    ...changed,
  };

  it('saves a whole number within the limits, and puts the usual value back', async () => {
    const calls = fakeApi({
      [PATH]: () => json(200, [setting]),
      [`${PATH}/${setting.key}`]: ({ method }) =>
        json(
          200,
          method === 'PUT'
            ? { ...setting, value: 7, isDefault: false, changedAt: '2026-12-16T08:00:00Z' }
            : setting
        ),
    });
    const { container } = show(<PlatformSettings />, 'admin.settings');
    const field = await screen.findByLabelText('Time to pay an invoice');
    await expectNoA11yViolations(container);

    await userEvent.clear(field);
    await userEvent.type(field, '31');
    await userEvent.click(screen.getByRole('button', { name: 'Save Time to pay an invoice' }));
    expect(screen.getByText('Enter a whole number from 1 to 30.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);

    await userEvent.clear(field);
    await userEvent.type(field, '7');
    await userEvent.click(screen.getByRole('button', { name: 'Save Time to pay an invoice' }));
    const reset = await screen.findByRole('button', { name: /back to 3 days/ });
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ value: 7 });
    expect(screen.getByLabelText('Time to pay an invoice')).toHaveValue(7);

    await userEvent.click(reset);
    await waitFor(() => expect(screen.getByLabelText('Time to pay an invoice')).toHaveValue(3));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });

  it('saves the organisation after saying what was emptied, and shows what is refused', async () => {
    const ORG = '/api/v1/admin/organisation';
    const organisation = {
      name: 'Phronesis',
      legalName: null,
      kraPin: 'P051234567X',
      email: 'help@phronesis.test',
      phone: null,
      address: 'Nairobi',
      ...changed,
    };
    const calls = fakeApi({
      [ORG]: ({ method }) =>
        method === 'PUT'
          ? problem(400, 'common.validation', 'Invalid', {
              phone: ['Enter a Kenyan mobile number, e.g. 0712 345 678.'],
            })
          : json(200, organisation),
    });
    const { container } = show(<OrganisationSettings />, 'admin.settings');
    await userEvent.clear(await screen.findByLabelText(/Address/));
    await userEvent.type(screen.getByLabelText(/Contact phone/), '12');
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('You have emptied: address.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Enter a Kenyan mobile number, e.g. 0712 345 678.')
    ).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({
      name: 'Phronesis',
      legalName: null,
      kraPin: 'P051234567X',
      email: 'help@phronesis.test',
      phone: '12',
      address: null,
    });
  });
});

describe('features and keeping records', () => {
  it('turns a feature on only after asking', async () => {
    const PATH = '/api/v1/admin/feature-flags';
    const flag = { key: 'classes', name: 'Live classes', phase: 8, enabled: false, ...changed };
    const calls = fakeApi({
      [PATH]: () => json(200, [flag]),
      [`${PATH}/classes`]: () => json(200, { ...flag, enabled: true }),
    });
    const { container } = show(<FeatureFlags />, 'admin.feature_flags');
    const toggle = await screen.findByRole('switch', { name: 'Live classes' });
    expect(toggle).not.toBeChecked();
    await expectNoA11yViolations(container);
    await userEvent.click(toggle);
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn it on' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Live classes' })).toBeChecked());
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ enabled: true });
  });

  it('says what the clean-up would remove, and warns before turning it on', async () => {
    const PATH = '/api/v1/admin/retention';
    const off = {
      enabled: false,
      nextRunAt: null,
      lastRun: null,
      rules: [
        {
          key: 'notices',
          name: 'Inbox notices',
          description: 'Read or not.',
          settingKey: 'retention.notices_days',
          days: 365,
          removesBefore: '2025-12-16T08:00:00Z',
          oldEnough: 1200,
        },
      ],
      ...changed,
    };
    const calls = fakeApi({
      [PATH]: ({ method }) =>
        json(
          200,
          method === 'PUT'
            ? {
                ...off,
                enabled: true,
                nextRunAt: '2026-12-16T23:00:00Z',
                lastRun: { at: '2026-12-15T23:00:00Z', removed: { notices: 1000, messages: 5 } },
              }
            : off
        ),
    });
    const { container } = show(<RetentionPage />, 'admin.retention');
    expect(await screen.findByText('1,200')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Change how long/ })).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
    await userEvent.click(screen.getByRole('button', { name: 'Turn the clean-up on' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('can’t be brought back');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn it on' }));
    expect(await screen.findByText('Next runs Thu 17 Dec 2026, 2:00 am EAT.')).toBeInTheDocument();
    expect(screen.getByText(/removed 1,005 records/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ enabled: true });
  });
});

describe('notice wording', () => {
  const PATH = '/api/v1/admin/notification-templates';
  const notice = {
    code: 'privacy.copy_ready',
    topic: 'Account',
    recipient: 'The person who asked',
    name: 'A copy of their data is ready',
    words: { title: 'Your copy is ready', message: 'Hello {person}', email: null },
    builtIn: { title: 'Your copy is ready', message: 'Hello {person}', email: null },
    isBuiltIn: true,
    placeholders: [{ name: 'person', description: 'Who it is about', sample: 'Wanjiku' }],
    ...changed,
  };
  const other = {
    ...notice,
    code: 'orders.paid',
    topic: 'Payments',
    name: 'An order is paid',
    words: { title: 'Paid', message: 'Thank you', email: null },
    isBuiltIn: false,
  };

  it('lists notices and finds them by word', async () => {
    fakeApi({ [PATH]: () => json(200, [notice, other]) });
    const { container } = show(<NoticeWording />, 'notifications.templates');
    expect(
      await screen.findByRole('link', { name: 'A copy of their data is ready' })
    ).toHaveAttribute('href', '/staff/notices/privacy.copy_ready');
    await expectNoA11yViolations(container);
    await userEvent.type(screen.getByLabelText('Find a notice'), 'thank');
    expect(screen.queryByRole('link', { name: notice.name })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'An order is paid' })).toBeInTheDocument();
  });

  it('previews, refuses what it cannot fill in, saves, and goes back to the supplied wording', async () => {
    const one = `${PATH}/${notice.code}`;
    let refuse = true;
    const calls = fakeApi({
      [PATH]: () => json(200, [notice]),
      [`${one}/preview`]: () =>
        json(200, { title: 'Ready', message: 'Hello Wanjiku', email: 'Hello Wanjiku' }),
      [one]: ({ method, body }) => {
        if (method === 'DELETE') return json(200, notice);
        if (refuse)
          return problem(400, 'common.validation', 'Invalid', {
            message: ["This notice can't fill in {amount}. Use {person}."],
          });
        return json(200, {
          ...notice,
          words: body,
          isBuiltIn: false,
          changedAt: '2026-12-16T08:00:00Z',
        });
      },
    });
    const { container } = show(<NoticeEditor code={notice.code} />, 'notifications.templates');
    const title = await screen.findByLabelText(/Title/);
    await userEvent.clear(title);
    await userEvent.type(title, 'Ready');
    await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Hello Wanjiku')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    // Changing the words takes the old preview away.
    await userEvent.type(title, '!');
    expect(screen.queryByText('Hello Wanjiku')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save wording' }));
    expect(await screen.findByText(/can't fill in \{amount\}/)).toBeInTheDocument();
    refuse = false;
    await userEvent.click(screen.getByRole('button', { name: 'Save wording' }));
    const back = await screen.findByRole('button', { name: 'Go back to the supplied wording' });
    expect(calls.findLast((c) => c.method === 'PUT')!.body).toEqual({
      title: 'Ready!',
      message: 'Hello {person}',
      email: null,
    });
    await userEvent.click(back);
    await userEvent.click(await screen.findByRole('button', { name: 'Go back to it' }));
    await waitFor(() => expect(screen.getByLabelText(/Title/)).toHaveValue('Your copy is ready'));
  });
});

describe('maintenance', () => {
  const ADMIN = '/api/v1/admin/maintenance';
  const PUBLIC = '/api/v1/maintenance';
  const closed = {
    active: true,
    message: 'We are moving to a bigger server.',
    expectedEnd: '2026-12-16T15:00:00Z',
  };
  const open = { active: false, message: null, expectedEnd: null };

  it('asks before closing, and sends the time as Nairobi time', async () => {
    const calls = fakeApi({
      [ADMIN]: ({ method }) =>
        json(200, {
          ...(method === 'PUT'
            ? { ...closed, changedAt: '2026-12-16T08:00:00Z' }
            : { ...open, changedAt: null }),
          changedBy: null,
        }),
    });
    const { container } = show(<MaintenancePage />, 'admin.maintenance');
    const close = await screen.findByRole('button', { name: 'Close for maintenance' });
    await userEvent.click(close);
    expect(screen.getByText(/Say what people should be told/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/What people are told/), closed.message);
    fireEvent.change(screen.getByLabelText(/Expected to open again/), {
      target: { value: '2026-12-16T18:00' },
    });
    await expectNoA11yViolations(container);
    await userEvent.click(close);
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);
    await userEvent.click(await screen.findByRole('button', { name: 'Close it now' }));
    expect(await screen.findByRole('button', { name: 'Open Phronesis again' })).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({
      ...closed,
      expectedEnd: '2026-12-16T15:00:00.000Z',
    });
  });

  it('covers the page with the message, keeps what was typed, and lifts when it opens', async () => {
    let state: unknown = closed;
    fakeApi({ [PUBLIC]: () => json(200, state) });
    show(
      <>
        <input aria-label="Essay" defaultValue="Half an essay" />
        <MaintenanceNotice />
      </>
    );
    const notice = await screen.findByRole('dialog', { name: "We'll be back soon" });
    expect(notice).toHaveTextContent(closed.message);
    expect(notice).toHaveTextContent('Wed 16 Dec 2026, 6:00 pm EAT');
    await expectNoA11yViolations(notice);
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalled();

    state = open;
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Essay')).toHaveValue('Half an essay');
  });

  it('checks as soon as the API refuses a request, and loads it once open again', async () => {
    let state: unknown = open;
    let down = false;
    const calls = fakeApi({
      [PUBLIC]: () => json(200, state),
      '/api/v1/admin/retention': () =>
        down
          ? json(503, { status: 503, code: 'platform.maintenance', detail: closed.message })
          : json(200, { enabled: true }),
    });
    function Loads() {
      const { data, error } = useApi().query.useQuery('get', '/api/v1/admin/retention');
      return <p>{error ? (error as unknown as ApiError).message : data ? 'Loaded' : 'Waiting'}</p>;
    }
    const first = show(<MaintenanceNotice />);
    await waitFor(() => expect(calls).toHaveLength(1));
    first.unmount();

    down = true;
    state = closed;
    show(
      <>
        <Loads />
        <MaintenanceNotice />
      </>
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findAllByText(closed.message)).toHaveLength(2);
    // Closed is not a hiccup: the request isn't repeated while it lasts.
    expect(calls.filter((c) => c.path.endsWith('/retention'))).toHaveLength(1);

    down = false;
    state = open;
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }));
    expect(await screen.findByText('Loaded')).toBeInTheDocument();
  });

  it('lets in the people who run it, reminding them, and leaves signing in open', async () => {
    const calls = fakeApi({ [PUBLIC]: () => json(200, closed) });
    const ui = (
      <>
        <MaintenanceReminder />
        <MaintenanceNotice />
      </>
    );
    const runner = show(ui, 'admin.maintenance');
    expect(await screen.findByText('Phronesis is closed for maintenance')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    runner.unmount();

    calls.length = 0;
    pathname = '/login';
    show(ui);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

it('puts every new page in the Staff Console navigation with its own permission', () => {
  const items = Object.fromEntries(
    STAFF_SECTIONS.flatMap((s) => s.items.map((i) => [i.href, i.permission]))
  );
  expect(items).toMatchObject({
    '/staff/audit': 'audit.view',
    '/staff/settings': 'admin.settings',
    '/staff/organisation': 'admin.settings',
    '/staff/maintenance': 'admin.maintenance',
    '/staff/features': 'admin.feature_flags',
    '/staff/retention': 'admin.retention',
    '/staff/notices': 'notifications.templates',
  });
});
