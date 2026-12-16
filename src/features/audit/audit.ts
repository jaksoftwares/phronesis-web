import type { components } from '@/lib/api/schema';
import { formatDate, formatDateTime } from '@/lib/format';

export type AuditEntry = components['schemas']['AuditEntryView'];

/** The parts of the platform actions are grouped by, and what one action in each is usually about. */
const AREAS: Record<string, { name: string; one: string }> = {
  admin: { name: 'Platform settings', one: 'Setting' },
  announcements: { name: 'Announcements', one: 'Announcement' },
  assessment: { name: 'Assessments', one: 'Assessment' },
  classes: { name: 'Live classes', one: 'Class' },
  content: { name: 'Content', one: 'Resource' },
  curriculum: { name: 'Curriculum', one: 'Curriculum' },
  entitlements: { name: 'Access given by hand', one: 'Access' },
  fees: { name: 'Fees', one: 'Fee' },
  learning: { name: 'Learning', one: 'Learning' },
  legal: { name: 'Legal documents', one: 'Legal document' },
  notifications: { name: 'Notifications', one: 'Notification' },
  orders: { name: 'Orders', one: 'Order' },
  payments: { name: 'Payments', one: 'Payment' },
  plans: { name: 'Plans', one: 'Plan' },
  privacy: { name: 'Privacy', one: 'Privacy' },
  refunds: { name: 'Refunds', one: 'Refund' },
  reports: { name: 'Reports', one: 'Report' },
  retention: { name: 'Keeping records', one: 'Clean-up of old records' },
  roles: { name: 'Roles', one: 'Role' },
  safeguarding: { name: 'Safeguarding', one: 'Concern' },
  security: { name: 'Security', one: 'Security' },
  staff: { name: 'Staff', one: 'Staff' },
  store: { name: 'Exam papers store', one: 'Store' },
  subscriptions: { name: 'Subscriptions', one: 'Subscription' },
  support: { name: 'Help desk', one: 'Support request' },
  teacher: { name: 'Teachers’ own steps', one: 'Teacher' },
  teachers: { name: 'Teacher review', one: 'Teacher' },
  users: { name: 'Accounts', one: 'Account' },
};

/** Codes that don't read as "the thing, then what was done to it". */
const ACTIONS: Record<string, string> = {
  'admin.feature_flags.set': 'Feature turned on or off',
  'admin.maintenance.set': 'Maintenance started, changed or ended',
  'admin.organisation.set': 'Organisation details changed',
  'admin.settings.set': 'Setting changed',
  'assessment.answer_grade': 'Answer marked',
  'assessment.configure': 'Assessment set up',
  'assessment.questions_set': 'Questions in an assessment changed',
  'classes.attendance_mark': 'Attendance recorded',
  'classes.concern': 'Class problem reported',
  'classes.earnings_rates': 'Teacher pay rates changed',
  'classes.feedback': 'Class feedback given',
  'classes.offering_change': 'Class listing published, unpublished or archived',
  'classes.no_show_report': 'Missed class reported',
  'classes.session_link': 'Class link set',
  'classes.session_notes': 'Class notes written',
  'content.co_author_add': 'Co-author added',
  'content.co_author_remove': 'Co-author removed',
  'content.comment': 'Comment made on a resource',
  'content.exam_set': 'Exam details set',
  'content.featured_set': 'Resource featured or no longer featured',
  'content.marking_scheme_link': 'Marking scheme linked',
  'content.resource_submit': 'Resource sent for review',
  'content.review_approve': 'Resource approved in review',
  'content.review_checks': 'Review checklist filled in',
  'content.review_reject': 'Resource rejected in review',
  'content.review_request_changes': 'Changes asked for in a review',
  'content.rights_evidence': 'Proof of rights added',
  'content.rights_evidence_open': 'Proof of rights opened',
  'content.take_down': 'Resource taken down',
  'content.takedown_decide': 'Takedown decided',
  'curriculum.import': 'Curriculum imported',
  'curriculum.offering_set': 'Subjects offered in a grade changed',
  'curriculum.reorder': 'Curriculum put in a new order',
  'fees.set_price': 'Fee changed',
  'legal.publish': 'Legal document published',
  'notifications.preferences': 'Notification choices changed',
  'notifications.template_set': 'Notice wording changed',
  'payments.open_proof': 'Proof of payment opened',
  'payments.submit': 'Payment reported',
  'plans.offer': 'Plan put on sale',
  'plans.withdraw': 'Plan taken off sale',
  'privacy.copy_download': 'Copy of personal data downloaded',
  'privacy.copy_request': 'Copy of personal data asked for',
  'privacy.deletion_request': 'Account deletion asked for',
  'reports.export': 'Report downloaded',
  'reports.export_downloaded': 'Report file downloaded',
  'reports.export_requested': 'Report file asked for',
  'retention.run': 'Old records removed',
  'retention.set': 'Clean-up of old records turned on or off',
  'safeguarding.concern_escalate': 'Concern passed up',
  'safeguarding.concern_note': 'Note added to a concern',
  'safeguarding.concern_severity': 'How serious a concern is changed',
  'safeguarding.restrict': 'Restriction put on a person',
  'security.reset_mfa': 'Two-step verification reset',
  'staff.invitation_revoke': 'Staff invitation withdrawn',
  'staff.invitation_resend': 'Staff invitation sent again',
  'staff.invite': 'Staff member invited',
  'staff.profile_update': 'Staff details changed',
  'store.buyer_details': 'Buyer details saved',
  'store.checkout': 'Store order placed',
  'store.product_list': 'Store product listed',
  'store.product_change': 'Store product unlisted, retired or featured',
  'store.scheme_request': 'Marking scheme asked for',
  'support.escalate': 'Support request passed up',
  'support.open_attachment': 'Support attachment opened',
  'support.reply': 'Support request answered',
  'support.status': 'Support request status changed',
  'support.triage': 'Support request sorted',
  'teacher.agreement_accept': 'Teacher agreement accepted',
  'teacher.application_submit': 'Teacher application sent',
  'teachers.application_assign': 'Teacher application assigned',
  'teachers.application_checklist': 'Application checklist filled in',
  'teachers.application_decide': 'Teacher application decided',
  'teachers.application_note': 'Note added to a teacher application',
  'teachers.document_review': 'Teacher’s document checked',
  'teachers.interview_schedule': 'Interview arranged',
  'teachers.standing_change': 'Teacher suspended, reinstated or revoked',
};

const DONE: Record<string, string> = {
  add: 'added',
  answer: 'answered',
  approve: 'approved',
  archive: 'archived',
  ask: 'asked',
  assign: 'assigned',
  block: 'blocked',
  cancel: 'cancelled',
  change: 'changed',
  classify: 'classified',
  close: 'closed',
  confirm: 'confirmed',
  create: 'created',
  decline: 'declined',
  deleted: 'deleted',
  grant: 'given',
  lift: 'lifted',
  moderate: 'moderated',
  move: 'moved',
  place: 'placed',
  publish: 'published',
  raise: 'raised',
  reactivate: 'reactivated',
  record: 'recorded',
  refuse: 'refused',
  reject: 'rejected',
  remove: 'taken away',
  rename: 'renamed',
  reopen: 'reopened',
  resolve: 'resolved',
  revoke: 'taken back',
  schedule: 'scheduled',
  set: 'set',
  start: 'started',
  suspend: 'suspended',
  unassign: 'unassigned',
  unblock: 'unblocked',
  unschedule: 'taken off the schedule',
  update: 'changed',
  upload: 'uploaded',
  withdraw: 'withdrawn',
};

/** Things whose name in a code isn't how people say it. */
const THINGS: Record<string, string> = {
  access: 'resource access',
  deletion: 'account deletion',
  file: 'resource file',
  item: 'curriculum item',
  offering: 'class listing',
  payout: 'teacher payout',
  product: 'store product',
  review: 'content review',
  scheme: 'marking-scheme request',
  session: 'class',
  sub_strand: 'sub-strand',
  version: 'resource version',
  work: 'assigned work',
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "class_booking", "classBooking" and "ClassBooking" as "Class booking". */
export const words = (name: string) =>
  capital(
    name
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_.]+/g, ' ')
      .toLowerCase()
  );

export const areaName = (area: string) => AREAS[area]?.name ?? words(area);

/** What was done, in plain words. An action added later still reads sensibly. */
export function actionName(action: string): string {
  const known = ACTIONS[action];
  if (known) return known;
  const [area = '', ...rest] = action.split('.');
  const parts = rest.join('_').split('_');
  const done = DONE[parts.at(-1) ?? ''];
  if (!done) return `${areaName(area)}: ${words(rest.join(' ')).toLowerCase()}`;
  const thing = parts.slice(0, -1).join('_');
  const subject = thing
    ? capital(THINGS[thing] ?? words(thing).toLowerCase())
    : (AREAS[area]?.one ?? words(area));
  return `${subject} ${done}`;
}

const RECORDS: Record<string, string> = {
  Attempt: 'Assessment attempt',
  ClassOffering: 'Class listing',
  ClassSession: 'Class',
  DataRequest: 'Privacy request',
  EarningsRates: 'Teacher pay rates',
  Entitlement: 'Access given',
  FeatureFlag: 'Feature',
  MaintenanceMode: 'Maintenance',
  OrganisationProfile: 'Organisation details',
  PaymentSubmission: 'Payment',
  ReportExport: 'Report file',
  SupportTicket: 'Support request',
  SystemSetting: 'Setting',
  User: 'Account',
};

export const recordName = (type: string) => RECORDS[type] ?? words(type);

/** Where a record can be opened, and the permission that page needs. */
const PAGES: Record<string, { path: string; permission: string }> = {
  Announcement: { path: '/staff/announcements', permission: 'announcements.manage' },
  Concern: { path: '/staff/concerns', permission: 'safeguarding.concerns' },
  DataRequest: { path: '/staff/privacy', permission: 'privacy.requests' },
  Order: { path: '/staff/orders', permission: 'orders.view' },
  Plan: { path: '/staff/plans', permission: 'plans.manage' },
  Resource: { path: '/staff/content', permission: 'content.manage' },
  StoreProduct: { path: '/staff/store', permission: 'store.manage' },
  SupportTicket: { path: '/staff/support', permission: 'support.tickets' },
  Teacher: { path: '/staff/users', permission: 'users.view' },
  TeacherApplication: { path: '/staff/teacher-applications', permission: 'teachers.review' },
  User: { path: '/staff/users', permission: 'users.view' },
};

export function recordPage(
  type: string | null,
  id: string | null,
  may: (permission: string) => boolean
): string | null {
  const page = type ? PAGES[type] : undefined;
  return page && id && may(page.permission) ? `${page.path}/${id}` : null;
}

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function plain(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Nothing';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length === 0 ? 'None' : value.map(plain).join('\n');
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([k, v]) => `${words(k)}: ${plain(v).replace(/\n/g, ', ')}`)
      .join('; ');
  const text = String(value);
  if (INSTANT.test(text) && !Number.isNaN(Date.parse(text))) return formatDateTime(text);
  if (DAY.test(text) && !Number.isNaN(Date.parse(text))) return formatDate(text);
  return text;
}

/** A recorded value as people read it. Lists and groups of values arrive as JSON. */
export function valueText(value: string | null): string {
  if (value === null) return 'Nothing';
  if (value === 'true' || value === 'false' || /^[[{]/.test(value)) {
    try {
      return plain(JSON.parse(value));
    } catch {
      // Someone's own text that happens to start with a bracket.
    }
  }
  return plain(value);
}
