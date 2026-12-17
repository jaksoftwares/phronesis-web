import { canAny, type Session, type Surface } from './session/permissions';
import { STAFF_CONSOLE_PERMISSIONS } from './staff-sections';

// Apart from navigation.ts: it needs the whole Staff Console menu, which public pages shouldn't load.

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
