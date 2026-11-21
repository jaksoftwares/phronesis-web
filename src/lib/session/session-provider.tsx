'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useSessionManager } from '@/lib/api/provider';
import type { MfaChallenge } from './session-manager';
import { can, canEnter, type Session, type Surface } from './permissions';

export type SessionState =
  | { status: 'loading'; session: null }
  /** `signedOut`: the person just signed out on this device (so no "return to" path is kept). */
  | { status: 'anonymous'; session: null; signedOut?: boolean }
  | { status: 'authenticated'; session: Session };

/** After the password: either signed in, or a second step (code, or staff set-up) is needed. */
export type SignInResult =
  { kind: 'signedIn'; session: Session } | { kind: 'secondStep'; challenge: MfaChallenge };

export interface SessionActions {
  /** Restores the session from the cookie, once per page load. Safe to call repeatedly. */
  restore(): void;
  /** Checks the password. Throws the API's refusal as an ApiError. */
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Finishes a two-step sign-in and loads the session. */
  completeMfa(challenge: MfaChallenge, code: string): Promise<Session>;
  signOut(): Promise<void>;
  /** Re-reads the session from /auth/me (e.g. after accepting updated terms). */
  reload(): Promise<void>;
}

const SessionContext = createContext<SessionState>({ status: 'anonymous', session: null });
const ActionsContext = createContext<SessionActions | null>(null);

/** Provides a fixed session (tests, Storybook). The app uses {@link SessionRoot}. */
export function SessionProvider({ value, children }: { value: SessionState; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * The real session for the app. Pages that need it (signed-in surfaces, sign-in) ask for it with
 * {@link useRestoredSession}; it is then restored from the HttpOnly cookie (refresh → /auth/me) once.
 * Until that settles the state is `loading`, so guards never flash a sign-in page at someone signed in.
 * Public pages never call the API for a session they don't use.
 */
export function SessionRoot({ children }: { children: ReactNode }) {
  const manager = useSessionManager();
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'loading', session: null });
  const started = useRef(false);

  const restore = useCallback(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const session = (await manager.refresh()) ? await manager.loadSession() : null;
        setState(
          session ? { status: 'authenticated', session } : { status: 'anonymous', session: null }
        );
      } catch {
        setState({ status: 'anonymous', session: null });
      }
    })();
  }, [manager]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      started.current = true;
      const step = await manager.signIn(email, password);
      if (step.kind === 'secondStep') return step;
      const session = await manager.loadSession();
      setState({ status: 'authenticated', session });
      return { kind: 'signedIn', session };
    },
    [manager]
  );

  const completeMfa = useCallback(
    async (challenge: MfaChallenge, code: string) => {
      await manager.verifyMfa(challenge, code);
      const session = await manager.loadSession();
      setState({ status: 'authenticated', session });
      return session;
    },
    [manager]
  );

  const signOut = useCallback(async () => {
    await manager.signOut();
    // Nothing fetched for this person may be shown to whoever uses the device next.
    queryClient.clear();
    setState({ status: 'anonymous', session: null, signedOut: true });
  }, [manager, queryClient]);

  const reload = useCallback(async () => {
    const session = await manager.loadSession();
    setState({ status: 'authenticated', session });
  }, [manager]);

  const actions = useMemo(
    () => ({ restore, signIn, completeMfa, signOut, reload }),
    [restore, signIn, completeMfa, signOut, reload]
  );

  return (
    <ActionsContext.Provider value={actions}>
      <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
    </ActionsContext.Provider>
  );
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}

/** The session, restoring it from the cookie first if this page load hasn't yet. */
export function useRestoredSession(): SessionState {
  const actions = useContext(ActionsContext);
  useEffect(() => {
    actions?.restore();
  }, [actions]);
  return useSession();
}

export function useSessionActions(): SessionActions {
  const actions = useContext(ActionsContext);
  if (!actions) {
    throw new Error('useSessionActions must be used inside <SessionRoot>.');
  }
  return actions;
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
  const state = useRestoredSession();
  if (state.status === 'loading') return loading;
  if (state.status === 'anonymous') return signIn;
  return canEnter(state.session, surface) ? children : denied;
}
