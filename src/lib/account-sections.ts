import {
  BookOpen,
  FileText,
  Library,
  ReceiptText,
  Repeat,
  ShieldCheck,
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
      { label: 'Sign-in and security', href: '/account/security', icon: ShieldCheck },
      {
        label: 'Parents and guardians',
        href: '/account/guardians',
        icon: Users,
        permission: 'learner.guardians',
      },
      { label: 'Agreements', href: '/account/agreements', icon: FileText },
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
        feature: 'plans',
      },
      { label: 'Subscriptions', href: '/account/subscriptions', icon: Repeat, feature: 'plans' },
    ],
  },
];
