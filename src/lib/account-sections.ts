import {
  Bell,
  BookOpen,
  DatabaseZap,
  FileCheck2,
  FileDown,
  FileText,
  Flag,
  Library,
  LifeBuoy,
  Megaphone,
  ReceiptText,
  Repeat,
  ShieldCheck,
  ShoppingCart,
  Tags,
  UserRound,
  Users,
} from 'lucide-react';
import type { NavSection } from '@/lib/navigation';

/** The account surface's pages, shared by /account and /plans. */
export const ACCOUNT_SECTIONS: readonly NavSection[] = [
  {
    items: [
      { label: 'Your account', href: '/account', icon: UserRound, exact: true },
      {
        label: 'Notifications',
        href: '/account/notifications',
        icon: Bell,
        feature: 'messaging',
      },
      { label: 'Announcements', href: '/announcements', icon: Megaphone, feature: 'messaging' },
      { label: 'Help', href: '/support', icon: LifeBuoy, feature: 'support' },
      { label: 'Sign-in and security', href: '/account/security', icon: ShieldCheck },
      {
        label: 'Parents and guardians',
        href: '/account/guardians',
        icon: Users,
        permission: 'learner.guardians',
      },
      { label: 'Safety', href: '/account/concerns', icon: Flag },
      { label: 'Agreements', href: '/account/agreements', icon: FileText },
      { label: 'Your data', href: '/account/privacy', icon: DatabaseZap },
      {
        label: 'Subjects',
        href: '/learn/subjects',
        icon: BookOpen,
        feature: 'subjects',
        permission: 'learner.profile',
      },
      {
        label: 'Library',
        href: '/learn/library',
        icon: Library,
        feature: 'library',
        permission: 'learner.profile',
      },
    ],
  },
  {
    title: 'Plans and payments',
    items: [
      { label: 'Plans', href: '/plans', icon: Tags, feature: 'plans' },
      {
        label: 'Orders and payments',
        href: '/account/orders',
        icon: ReceiptText,
        feature: { anyOf: ['plans', 'exam-store'] },
      },
      { label: 'Subscriptions', href: '/account/subscriptions', icon: Repeat, feature: 'plans' },
    ],
  },
  {
    title: 'Exam papers',
    items: [
      { label: 'Cart', href: '/account/cart', icon: ShoppingCart, feature: 'exam-store' },
      { label: 'My papers', href: '/account/purchases', icon: FileDown, feature: 'exam-store' },
      {
        label: 'Marking schemes',
        href: '/account/marking-schemes',
        icon: FileCheck2,
        feature: 'exam-store',
      },
    ],
  },
];
