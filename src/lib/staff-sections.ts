import {
  Archive,
  Ban,
  Building2,
  CalendarDays,
  HandCoins,
  Siren,
  BookOpen,
  ClipboardCheck,
  Banknote,
  BarChart3,
  CreditCard,
  EyeOff,
  FileClock,
  FileDown,
  FileStack,
  ShoppingBag,
  ReceiptText,
  Scale,
  FileCheck,
  FileText,
  GraduationCap,
  PenLine,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Library,
  LifeBuoy,
  ListChecks,
  MailOpen,
  Megaphone,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldQuestion,
  ToggleRight,
  UserX,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';
import type { NavSection } from './navigation';

/** The Staff Console's pages. Each shows only to people holding its permission (D-009). */
export const STAFF_SECTIONS: readonly NavSection[] = [
  {
    title: 'Management',
    items: [
      {
        label: 'Dashboard',
        href: '/staff',
        icon: LayoutDashboard,
        permission: 'reports.view',
        exact: true,
      },
      {
        label: 'Reports',
        href: '/staff/reports',
        icon: BarChart3,
        permission: 'reports.view',
      },
    ],
  },
  {
    title: 'People',
    items: [
      { label: 'Users', href: '/staff/users', icon: Users, permission: 'users.view' },
      {
        label: 'Support',
        href: '/staff/support',
        icon: LifeBuoy,
        permission: 'support.tickets',
        feature: 'support',
      },
      {
        label: 'Learners',
        href: '/staff/learners',
        icon: GraduationCap,
        permission: 'learners.view_progress',
        feature: 'learning',
      },
      {
        label: 'Staff and invitations',
        href: '/staff/team',
        icon: UserCog,
        permission: 'staff.manage',
      },
      {
        label: 'Departments',
        href: '/staff/departments',
        icon: Building2,
        permission: 'staff.manage',
      },
    ],
  },
  {
    title: 'Safeguarding and privacy',
    items: [
      {
        label: 'Concerns',
        href: '/staff/concerns',
        icon: ShieldQuestion,
        permission: 'safeguarding.concerns',
      },
      {
        label: 'Restrictions',
        href: '/staff/restrictions',
        icon: Ban,
        permission: 'safeguarding.restrict',
      },
      {
        label: 'Takedowns',
        href: '/staff/takedowns',
        icon: EyeOff,
        permission: 'content.takedown',
      },
      {
        label: 'Data requests',
        href: '/staff/privacy',
        icon: UserX,
        permission: 'privacy.requests',
      },
    ],
  },
  {
    title: 'Academic review',
    items: [
      {
        label: 'Teacher applications',
        href: '/staff/teacher-applications',
        icon: ClipboardCheck,
        permission: 'teachers.review',
        feature: 'teacher-applications',
      },
      {
        label: 'Content review',
        href: '/staff/content-review',
        icon: FileCheck,
        permission: 'content.review',
      },
      {
        label: 'Marking',
        href: '/staff/grading',
        icon: PenLine,
        permission: 'assessments.grade',
        feature: 'assessments',
      },
    ],
  },
  {
    title: 'Curriculum and content',
    items: [
      {
        label: 'Curriculum',
        href: '/staff/curriculum',
        icon: BookOpen,
        permission: 'curriculum.manage',
      },
      {
        label: 'Content',
        href: '/staff/content',
        icon: Library,
        permission: 'content.manage',
      },
      {
        label: 'Question bank',
        href: '/staff/questions',
        icon: ListChecks,
        permission: 'content.manage',
        feature: 'assessments',
      },
    ],
  },
  {
    title: 'Classes',
    items: [
      {
        label: 'Classes',
        href: '/staff/classes',
        icon: CalendarDays,
        permission: 'classes.manage',
        feature: 'classes',
        // Incidents live under this address too.
        exact: true,
      },
      {
        label: 'Class incidents',
        href: '/staff/classes/incidents',
        icon: Siren,
        permission: 'safeguarding.incidents',
        feature: 'classes',
      },
    ],
  },
  {
    title: 'Finance',
    items: [
      {
        label: 'Plans',
        href: '/staff/plans',
        icon: CreditCard,
        permission: 'plans.manage',
      },
      {
        label: 'Payments to check',
        href: '/staff/payments',
        icon: Banknote,
        permission: 'payments.confirm',
      },
      {
        label: 'Orders',
        href: '/staff/orders',
        icon: ReceiptText,
        permission: 'orders.view',
      },
      {
        label: 'Reconciliation',
        href: '/staff/reconciliation',
        icon: Scale,
        permission: 'finance.reports',
      },
      {
        label: 'Teacher earnings',
        href: '/staff/earnings',
        icon: HandCoins,
        permission: 'earnings.manage',
        feature: 'classes',
      },
    ],
  },
  {
    title: 'Exam papers store',
    items: [
      {
        label: 'Store products',
        href: '/staff/store',
        icon: FileStack,
        permission: 'store.manage',
        feature: 'exam-store',
        exact: true,
      },
      {
        label: 'Store sales',
        href: '/staff/store/sales',
        icon: ShoppingBag,
        permission: 'store.manage',
        feature: 'exam-store',
      },
      {
        label: 'Marking-scheme requests',
        href: '/staff/store/marking-schemes',
        icon: FileClock,
        permission: 'store.marking_schemes',
        feature: 'exam-store',
      },
      {
        label: 'Downloads log',
        href: '/staff/store/downloads',
        icon: FileDown,
        permission: 'store.manage',
        feature: 'exam-store',
      },
      {
        label: 'Store reports',
        href: '/staff/store/reports',
        icon: BarChart3,
        permission: 'store.manage',
        feature: 'exam-store',
      },
    ],
  },
  {
    title: 'Access',
    items: [
      {
        label: 'Roles and permissions',
        href: '/staff/roles',
        icon: KeyRound,
        permission: 'roles.view',
      },
      {
        label: 'Security events',
        href: '/staff/security',
        icon: ShieldAlert,
        permission: 'security.view_events',
      },
      { label: 'Audit trail', href: '/staff/audit', icon: ScrollText, permission: 'audit.view' },
    ],
  },
  {
    title: 'Platform',
    items: [
      {
        label: 'Announcements',
        href: '/staff/announcements',
        icon: Megaphone,
        permission: 'announcements.manage',
        feature: 'messaging',
      },
      {
        label: 'Legal documents',
        href: '/staff/legal',
        icon: FileText,
        permission: 'legal.publish',
      },
      {
        label: 'Notice wording',
        href: '/staff/notices',
        icon: MailOpen,
        permission: 'notifications.templates',
      },
      {
        label: 'Organisation details',
        href: '/staff/organisation',
        icon: Landmark,
        permission: 'admin.settings',
      },
      { label: 'Settings', href: '/staff/settings', icon: Settings, permission: 'admin.settings' },
      {
        label: 'Features',
        href: '/staff/features',
        icon: ToggleRight,
        permission: 'admin.feature_flags',
      },
      {
        label: 'Keeping records',
        href: '/staff/retention',
        icon: Archive,
        permission: 'admin.retention',
      },
      {
        label: 'Maintenance',
        href: '/staff/maintenance',
        icon: Wrench,
        permission: 'admin.maintenance',
      },
    ],
  },
];

/** Permissions that open at least one Staff Console page. */
export const STAFF_CONSOLE_PERMISSIONS: readonly string[] = [
  ...new Set(STAFF_SECTIONS.flatMap((s) => s.items.map((i) => i.permission ?? ''))),
].filter(Boolean);
