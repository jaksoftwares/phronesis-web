/**
 * Who is signed in, as returned by /auth/me (Phase 2). The UI uses permissions to decide what to *show*;
 * the API is always the authority (hidden is not secure).
 */

export type Surface = 'learn' | 'family' | 'teach' | 'staff' | 'account';

export interface SessionUser {
  id: string;
  displayName: string;
  email: string;
}

/** A current terms or privacy version the person has not accepted yet. */
export interface PendingAgreement {
  kind: 'Terms' | 'Privacy';
  version: number;
  title: string;
  changeSummary: string | null;
}

export type ProfileKind = 'learner' | 'guardian';

export interface Session {
  user: SessionUser;
  roles: readonly string[];
  permissions: readonly string[];
  /** Surfaces this person may enter, derived by the API from their roles and profiles. */
  surfaces: readonly Surface[];
  /** Asked for before anything else in a signed-in surface. */
  pendingAgreements: readonly PendingAgreement[];
  /** Onboarding details still missing, asked for straight after the agreements. */
  profilesToComplete: readonly ProfileKind[];
  mfa: {
    enabled: boolean;
    /** Holds a staff role, but this sign-in did not pass two-step verification, so staff access is withheld. */
    staffAccessNeedsSetUp: boolean;
  };
}

export function can(session: Session | null, permission: string): boolean {
  return session?.permissions.includes(permission) ?? false;
}

export function canAll(session: Session | null, permissions: readonly string[]): boolean {
  return permissions.every((p) => can(session, p));
}

export function canAny(session: Session | null, permissions: readonly string[]): boolean {
  return permissions.some((p) => can(session, p));
}

export function canEnter(session: Session | null, surface: Surface): boolean {
  return session?.surfaces.includes(surface) ?? false;
}
