import { Building2, KeyRound, UserCog, Users } from 'lucide-react';
import type { NavSection } from './navigation';

/** The Staff Console's pages. Each shows only to people holding its permission (D-009). */
export const STAFF_SECTIONS: readonly NavSection[] = [
  {
    title: 'People',
    items: [
      { label: 'Users', href: '/staff/users', icon: Users, permission: 'users.view' },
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
    title: 'Access',
    items: [
      {
        label: 'Roles and permissions',
        href: '/staff/roles',
        icon: KeyRound,
        permission: 'roles.view',
      },
    ],
  },
];

/** Permissions that open at least one Staff Console page. */
export const STAFF_CONSOLE_PERMISSIONS: readonly string[] = [
  ...new Set(STAFF_SECTIONS.flatMap((s) => s.items.map((i) => i.permission ?? ''))),
].filter(Boolean);
