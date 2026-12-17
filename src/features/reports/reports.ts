import type { components } from '@/lib/api/schema';
import type { FeatureGate } from '@/lib/feature-gate';
import { formatDate, formatKes, LOCALE, TIME_ZONE } from '@/lib/format';

type Schemas = components['schemas'];
export type ReportKind = NonNullable<Schemas['ReportKind']>;
export type ReportUnit = Schemas['ReportUnit'];
export type ReportGrouping = Schemas['ReportGrouping'];
export type ReportTable = Schemas['ReportTable'];
export type ReportRow = Schemas['ReportRow'];
export type ReportView = Schemas['ReportView'];
export type Value = number | string | null;

interface ReportDefinition {
  slug: string;
  name: string;
  description: string;
  /** Beyond `reports.view`. */
  permission?: string;
  feature?: FeatureGate;
  filters: 'academic' | 'plan' | 'none';
}

/** Reports by kind. The slug is both the page's address and the API's. */
export const REPORTS: Record<ReportKind, ReportDefinition> = {
  Learners: {
    slug: 'learners',
    name: 'Learners',
    description: 'Who joined, who is learning, and who is on a paid plan.',
    filters: 'academic',
  },
  Teachers: {
    slug: 'teachers',
    name: 'Teachers',
    description: 'Applications, decisions and active teachers.',
    feature: 'teacher-applications',
    filters: 'academic',
  },
  Content: {
    slug: 'content',
    name: 'Content',
    description: 'Resources published and updated, and how often they are opened.',
    filters: 'academic',
  },
  Assessments: {
    slug: 'assessments',
    name: 'Assessments',
    description: 'Attempts started, submitted and marked, and average results.',
    feature: 'assessments',
    filters: 'academic',
  },
  Classes: {
    slug: 'classes',
    name: 'Classes and attendance',
    description: 'Classes held, attendance and ratings.',
    feature: 'classes',
    filters: 'academic',
  },
  Subscriptions: {
    slug: 'subscriptions',
    name: 'Subscriptions',
    description: 'Plans started, ended and cancelled.',
    feature: 'plans',
    filters: 'plan',
  },
  Payments: {
    slug: 'payments',
    name: 'Revenue',
    description: 'Money received and refunded, by what was sold.',
    permission: 'finance.reports',
    filters: 'none',
  },
};

export const REPORT_KINDS = Object.keys(REPORTS) as ReportKind[];

export const kindFromSlug = (slug: string) => REPORT_KINDS.find((k) => REPORTS[k].slug === slug);

/** Dashboard sections and figures about modules that may not be released yet. */
export const SECTION_FEATURES: Record<string, FeatureGate> = {
  teachers: 'teacher-applications',
  assessments: 'assessments',
  classes: 'classes',
  subscriptions: 'plans',
  papers: 'exam-store',
};
export const FIGURE_FEATURES: Record<string, FeatureGate> = {
  openMissed: 'classes',
  openRequests: 'support',
  escalated: 'support',
};
export const COUNTY_FEATURES: Record<string, FeatureGate> = {
  attended: 'classes',
  places: 'classes',
  buyers: 'exam-store',
  orders: 'exam-store',
  copies: 'exam-store',
  sales: 'exam-store',
};
export const SERVICE_FEATURES: Record<string, FeatureGate> = {
  supportReply: 'support',
  supportResolved: 'support',
  teacherReview: 'teacher-applications',
  schemeReview: 'exam-store',
};

export const GROUPINGS: Record<ReportGrouping, string> = {
  Day: 'By day',
  Week: 'By week',
  Month: 'By month',
};

const count = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });

export const NOTHING = '–';

/** A figure as people read it, such as "KES 1,200", "85%" or "4.5 out of 5". */
export function written(value: Value, unit: ReportUnit): string {
  if (value === null) return NOTHING;
  const n = Number(value);
  switch (unit) {
    case 'Money':
      return formatKes(n);
    case 'Percent':
      return `${count.format(n)}%`;
    case 'Days':
      return n === 1 ? '1 day' : `${count.format(n)} days`;
    case 'Rating':
      return `${count.format(n)} out of 5`;
    case 'Count':
      return count.format(n);
  }
}

/** The same, short enough for a chart's axis. */
export function onAxis(value: number, unit: ReportUnit): string {
  if (unit === 'Percent') return `${value}%`;
  return Math.abs(value) >= 10_000 ? compact.format(value) : count.format(value);
}

/** Row names that are the platform's own words ("PastPaper") as people read them ("Past paper"). */
export function rowName(row: Pick<ReportRow, 'key' | 'name'>): string {
  if (row.name !== row.key || !/^[A-Z][a-z]+(?:[A-Z][a-z]+)*$/.test(row.name)) return row.name;
  const words = row.name.replace(/(?!^)([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const month = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  month: 'short',
  year: 'numeric',
});
const day = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
});

/** A period by its first day: "Nov 2026", "Week from Mon 23 Nov 2026" or "Mon 23 Nov 2026". */
export function periodName(start: string, grouping: ReportGrouping): string {
  if (grouping === 'Month') return month.format(new Date(start));
  return grouping === 'Week' ? `Week from ${formatDate(start)}` : formatDate(start);
}

export const periodTick = (start: string, grouping: ReportGrouping) =>
  (grouping === 'Month' ? month : day).format(new Date(start));

/** Kenya's date today, as a date input value. */
export function today(): string {
  return new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
}

export const startOfMonth = () => `${today().slice(0, 8)}01`;

/** The first day of the month eleven months ago: with this one, twelve months. */
export function startOfYearSoFar(): string {
  const [y, m] = today().split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 12, 1)).toISOString().slice(0, 10);
}

/** Axis marks at round numbers that take in every value, and nought. */
export function scale(values: readonly number[], unit: ReportUnit): number[] {
  if (unit === 'Percent') return [0, 25, 50, 75, 100];
  if (unit === 'Rating') return [0, 1, 2, 3, 4, 5];
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  if (low === high) return [0, 1];
  const rough = (high - low) / 4;
  const size = 10 ** Math.floor(Math.log10(rough));
  const nice = [1, 2, 5, 10].map((n) => n * size).find((s) => s >= rough)!;
  const step = unit === 'Count' ? Math.max(1, nice) : nice;
  const marks: number[] = [];
  for (let i = Math.floor(low / step); i <= Math.ceil(high / step); i++) marks.push(i * step);
  return marks;
}
