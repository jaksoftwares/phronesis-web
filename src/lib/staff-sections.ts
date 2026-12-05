import {
  Building2,
  BookOpen,
  ClipboardCheck,
  Banknote,
  CreditCard,
  ReceiptText,
  Scale,
  FileCheck,
  FileText,
  GraduationCap,
  PenLine,
  KeyRound,
  Library,
  ListChecks,
  ShieldAlert,
  UserCog,
  Users,
} from 'lucide-react';
import type { NavSection } from './navigation';

/** The Staff Console's pages. Each shows only to people holding its permission (D-009). */
export const STAFF_SECTIONS: readonly NavSection[] = [
  {
    title: 'People',
    items: [
      { label: 'Users', href: '/staff/users', icon: Users, permission: 'users.view' },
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
    ],
  },
  {
    title: 'Platform',
    items: [
      {
        label: 'Legal documents',
        href: '/staff/legal',
        icon: FileText,
        permission: 'legal.publish',
      },
    ],
  },
];

/** Permissions that open at least one Staff Console page. */
export const STAFF_CONSOLE_PERMISSIONS: readonly string[] = [
  ...new Set(STAFF_SECTIONS.flatMap((s) => s.items.map((i) => i.permission ?? ''))),
].filter(Boolean);
