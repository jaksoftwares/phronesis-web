import type { components } from '@/lib/api/schema';

type Audience = components['schemas']['PlanAudience'];
type Grant = components['schemas']['PlanEntitlement'];

/** What a plan can grant (the API's entitlement catalogue), with who may be granted it. */
export const GRANTS: readonly {
  key: string;
  audience: Audience;
  label: string;
  hint: string;
  counted?: boolean;
  gradeScoped?: boolean;
}[] = [
  {
    key: 'content.premium',
    audience: 'Learner',
    label: 'Premium learning resources',
    hint: 'Every premium note, video and paper in the library. Optionally only some grades.',
    gradeScoped: true,
  },
  {
    key: 'assessment.mock_exams',
    audience: 'Learner',
    label: 'Mock exams',
    hint: 'Mock exams in the assessment library.',
  },
  {
    key: 'class.session_credits',
    audience: 'Learner',
    label: 'Live session credits',
    hint: 'One-to-one live sessions, used up as they are booked.',
    counted: true,
  },
  {
    key: 'class.group_access',
    audience: 'Learner',
    label: 'Group classes',
    hint: 'Joining group live classes.',
  },
  {
    key: 'teacher.arena_access',
    audience: 'Teacher',
    label: 'Teacher Arena licence',
    hint: 'An active teacher may teach and contribute while it lasts.',
  },
];

/** "1 month", "3 days", "1 hour" from an ISO-8601 duration with one unit. */
export function durationLabel(iso: string): string {
  const hours = /^PT(\d+)H$/.exec(iso);
  const other = /^P(\d+)([DWMY])$/.exec(iso);
  const n = Number(hours?.[1] ?? other?.[1]);
  const unit = hours
    ? 'hour'
    : ({ D: 'day', W: 'week', M: 'month', Y: 'year' } as const)[
        other?.[2] as 'D' | 'W' | 'M' | 'Y'
      ];
  if (!unit || !Number.isFinite(n)) return iso;
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** "Live session credits: 4", "Premium learning resources (Grades 7, 8)". */
export function grantLabel(g: Pick<Grant, 'key' | 'quantity' | 'grades'>): string {
  const known = GRANTS.find((k) => k.key === g.key);
  const label = known?.label ?? g.key;
  if (g.quantity != null) return `${label}: ${Number(g.quantity)}`;
  if (g.grades && g.grades.length > 0)
    return `${label} (Grades ${g.grades.map(Number).join(', ')})`;
  return label;
}
