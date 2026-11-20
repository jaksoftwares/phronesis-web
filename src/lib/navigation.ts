import type { LucideIcon } from 'lucide-react';
import { can, type Session } from './session/permissions';

/**
 * A navigation entry. Each module adds its own entries when it is built; an entry appears only when
 * its module is released (server-side feature flag, GET /api/v1/features) and, where set, the person
 * holds the permission. Nothing unreleased is ever linked (implementation plan §3.5).
 */
export interface NavItem {
  label: string;
  href: string;
  icon?: LucideIcon;
  /** Feature flag key, e.g. 'exam-store'. Omit for platform pages that are always available. */
  feature?: string;
  /** Permission code, e.g. 'payments.confirm'. Omit when any member of the surface may see it. */
  permission?: string;
}

export interface NavSection {
  title?: string;
  items: readonly NavItem[];
}

export function isVisible(
  item: NavItem,
  enabledFeatures: ReadonlySet<string>,
  session: Session | null
): boolean {
  if (item.feature && !enabledFeatures.has(item.feature)) return false;
  if (item.permission && !can(session, item.permission)) return false;
  return true;
}

/** Visible items per section; sections left empty are dropped. */
export function visibleSections(
  sections: readonly NavSection[],
  enabledFeatures: ReadonlySet<string>,
  session: Session | null
): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => isVisible(item, enabledFeatures, session)),
    }))
    .filter((section) => section.items.length > 0);
}

/** Active when the path is the item itself or below it (but "/" only matches exactly). */
export function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
