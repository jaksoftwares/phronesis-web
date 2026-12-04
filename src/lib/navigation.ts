import type { LucideIcon } from 'lucide-react';
import { can, canAny, type Session, type Surface } from './session/permissions';
import { STAFF_CONSOLE_PERMISSIONS } from './staff-sections';

/**
 * A navigation entry. Each module adds its own entries when it is built; an entry appears only when
 * its module is released (server-side feature flag, GET /api/v1/features) and, where set, the person
 * holds the permission. Nothing unreleased is ever linked (implementation plan §3.5).
 */
export interface NavItem {
  label: string;
  href: string;
  icon?: LucideIcon;
  /** Feature flag key, e.g. 'exam-store', or several that must all be released. Omit for platform pages. */
  feature?: string | readonly string[];
  /** Permission code, e.g. 'payments.confirm'. Omit when any member of the surface may see it. */
  permission?: string;
  /** Active only on this exact address, not on pages under it (an area's overview page). */
  exact?: boolean;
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
  const features = typeof item.feature === 'string' ? [item.feature] : (item.feature ?? []);
  if (features.some((f) => !enabledFeatures.has(f))) return false;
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

/**
 * Home page of each surface. Only surfaces that have been built are listed; a person whose surfaces
 * are not built yet lands on their account page (which every signed-in person has).
 */
const SURFACE_HOMES: Partial<Record<Surface, string>> = {
  staff: '/staff',
  teach: '/teach',
  family: '/family',
  account: '/account',
};

const LANDING_ORDER: readonly Surface[] = ['staff', 'teach', 'learn', 'family', 'account'];

/** Where someone goes after signing in: the first built surface they may use. */
export function landingFor(session: Session): string {
  for (const surface of LANDING_ORDER) {
    const home = SURFACE_HOMES[surface];
    // A staff role whose console pages aren't built yet (e.g. Finance Admin) has nothing to open there.
    if (surface === 'staff' && !canAny(session, STAFF_CONSOLE_PERMISSIONS)) continue;
    if (home && session.surfaces.includes(surface)) return home;
  }
  return '/account';
}

/**
 * A `next` parameter is honoured only if it is a path on this site; anything else (another origin,
 * a protocol-relative `//host`, a backslash trick) is ignored, so the sign-in page can't be used to
 * send people to a look-alike site.
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  try {
    const url = new URL(next, 'https://phronesis.invalid');
    if (url.origin !== 'https://phronesis.invalid' || url.pathname === '/login') return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

/** Active when the path is the item itself or below it (but "/" only matches exactly). */
export function isActive(href: string, pathname: string, exact = false): boolean {
  if (href === '/' || exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
