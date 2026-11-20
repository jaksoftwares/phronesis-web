'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { can, canEnter, type Session, type Surface } from './permissions';

export type SessionState =
  | { status: 'loading'; session: null }
  | { status: 'anonymous'; session: null }
  | { status: 'authenticated'; session: Session };

const SessionContext = createContext<SessionState>({ status: 'anonymous', session: null });

/**
 * Provides the current session. Phase 2 (identity) supplies `value` from the refresh → /auth/me flow;
 * everything below reads it through `useSession`, `<Can>` and `<SurfaceGuard>`.
 */
export function SessionProvider({ value, children }: { value: SessionState; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}

export function usePermission(permission: string): boolean {
  return can(useSession().session, permission);
}

/** Renders children only when the signed-in person holds `permission` (otherwise `fallback`). */
export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: string;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return usePermission(permission) ? children : fallback;
}

/**
 * Surface layouts (learn, family, teach, staff, account) wrap their content in this guard.
 * `loading` shows while the session is restored; `denied` (the NoPermission state) when signed in
 * without access; `signIn` when signed out. The API enforces the same rules independently.
 */
export function SurfaceGuard({
  surface,
  loading,
  denied,
  signIn,
  children,
}: {
  surface: Surface;
  loading: ReactNode;
  denied: ReactNode;
  signIn: ReactNode;
  children: ReactNode;
}) {
  const state = useSession();
  if (state.status === 'loading') return loading;
  if (state.status === 'anonymous') return signIn;
  return canEnter(state.session, surface) ? children : denied;
}
