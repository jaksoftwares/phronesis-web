import { describe, expect, it } from 'vitest';
import { ApiError, apiErrorFromResponse, isApiError, userMessage } from '@/lib/api/errors';
import { formatDate, formatDateTime, formatKes, formatTime, normaliseCode } from '@/lib/format';
import { isActive, visibleSections, type NavSection } from '@/lib/navigation';
import { can, canAny, canEnter, type Session } from '@/lib/session/permissions';
import { pageWindow } from '@/components/ui/navigation';

describe('format', () => {
  it('formats Kenyan shillings', () => {
    expect(formatKes(2000)).toBe('KES 2,000');
    expect(formatKes('1250.5')).toBe('KES 1,250.50');
    expect(() => formatKes('abc')).toThrow(RangeError);
  });

  it('formats dates and times in Africa/Nairobi regardless of input zone', () => {
    // 13:00 UTC is 4:00 pm in Nairobi (UTC+3).
    const instant = '2026-11-24T13:00:00Z';
    expect(formatDate(instant)).toBe('Tue 24 Nov 2026');
    expect(formatTime(instant)).toBe('4:00 pm EAT');
    expect(formatDateTime(instant)).toBe('Tue 24 Nov 2026, 4:00 pm EAT');
  });

  it('normalises M-PESA codes', () => {
    expect(normaliseCode(' sk4 ab12cd ')).toBe('SK4AB12CD');
  });
});

describe('api errors', () => {
  it('normalises ProblemDetails with field errors and trace id', async () => {
    const response = new Response(
      JSON.stringify({
        title: 'One or more fields are invalid.',
        status: 400,
        code: 'common.validation_failed',
        traceId: 'web-1234abcd',
        errors: { email: ['Email is required.'] },
      }),
      { status: 400, headers: { 'content-type': 'application/problem+json' } }
    );
    const error = await apiErrorFromResponse(response);
    expect(isApiError(error)).toBe(true);
    expect(error.code).toBe('common.validation_failed');
    expect(error.traceId).toBe('web-1234abcd');
    expect(error.isValidation).toBe(true);
    expect(error.fieldErrors.email).toEqual(['Email is required.']);
    expect(error.isTransient).toBe(false);
  });

  it('never shows server internals for 5xx', async () => {
    const error = await apiErrorFromResponse(new Response('stack trace here', { status: 500 }));
    expect(error.message).toBe('Something went wrong on our side. Please try again.');
    expect(error.code).toBe('server.unexpected');
    expect(error.isTransient).toBe(true);
  });

  it('gives a safe message for unknown errors', () => {
    expect(userMessage(new Error('internal'))).toBe('Something went wrong. Please try again.');
    expect(
      userMessage(new ApiError({ status: 404, code: 'common.not_found', message: 'Not here.' }))
    ).toBe('Not here.');
  });
});

const session: Session = {
  user: { id: 'u1', displayName: 'Amani Otieno', email: 'amani@example.com' },
  roles: ['FinanceAdmin'],
  permissions: ['payments.confirm', 'payments.view'],
  surfaces: ['staff', 'account'],
  pendingAgreements: [],
  profilesToComplete: [],
  mfa: { enabled: false, staffAccessNeedsSetUp: false },
};

describe('permissions', () => {
  it('checks permissions and surfaces', () => {
    expect(can(session, 'payments.confirm')).toBe(true);
    expect(can(session, 'admin.jobs')).toBe(false);
    expect(can(null, 'payments.view')).toBe(false);
    expect(canAny(session, ['admin.jobs', 'payments.view'])).toBe(true);
    expect(canEnter(session, 'staff')).toBe(true);
    expect(canEnter(session, 'learn')).toBe(false);
  });
});

describe('navigation', () => {
  const sections: NavSection[] = [
    { items: [{ label: 'Dashboard', href: '/staff' }] },
    {
      title: 'Finance',
      items: [
        {
          label: 'Payments',
          href: '/staff/payments',
          feature: 'plans',
          permission: 'payments.view',
        },
        {
          label: 'Exam orders',
          href: '/staff/exam-orders',
          feature: 'exam-store',
          permission: 'store.orders.view',
        },
      ],
    },
  ];

  it('shows only released modules the person may use, and drops empty sections', () => {
    expect(
      visibleSections(sections, new Set(), session).map((s) => s.items.map((i) => i.label))
    ).toEqual([['Dashboard']]);
    expect(
      visibleSections(sections, new Set(['plans', 'exam-store']), session)[1]?.items.map(
        (i) => i.label
      )
    ).toEqual(['Payments']);
  });

  it('shows an entry needing several modules only once all of them are released', () => {
    const questions: NavSection[] = [
      {
        items: [
          {
            label: 'My questions',
            href: '/teach/questions',
            feature: ['contributions', 'assessments'],
          },
        ],
      },
    ];
    expect(visibleSections(questions, new Set(['contributions']), session)).toEqual([]);
    expect(
      visibleSections(questions, new Set(['contributions', 'assessments']), session)[0]?.items
    ).toHaveLength(1);
  });

  it('marks parents active but not the root for every path', () => {
    expect(isActive('/staff/payments', '/staff/payments/123')).toBe(true);
    expect(isActive('/staff/pay', '/staff/payments')).toBe(false);
    expect(isActive('/', '/staff')).toBe(false);
  });
});

describe('pagination window', () => {
  it('shows first, last and neighbours with gaps', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(5, 10)).toEqual([1, 'gap', 4, 5, 6, 'gap', 10]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });
});
