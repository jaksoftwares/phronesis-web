import { apiErrorFromResponse, networkError } from '@/lib/api/errors';
import type { components } from '@/lib/api/schema';
import type { Session, Surface, ProfileKind } from './permissions';
import { tokenStore } from './token-store';

type AccessTokenResponse = components['schemas']['AccessTokenResponse'];
type MeResponse = components['schemas']['MeResponse'];
type EnrolledSignInResponse = components['schemas']['EnrolledSignInResponse'];
export type MfaSetup = components['schemas']['MfaSetupResponse'];

/** The password was right; a second step comes next (enter a code, or — staff — set up two-step first). */
export interface MfaChallenge {
  challengeToken: string;
  purpose: 'Verify' | 'Enrol';
  expiresAt: string;
}

export type SignInStep = { kind: 'signedIn' } | { kind: 'secondStep'; challenge: MfaChallenge };

/** Refresh this long before the access token expires, so requests never meet an expired token. */
const REFRESH_AHEAD_MS = 60_000;
/** Pause before retrying a refresh that lost a race with another tab (`auth.refresh_superseded`). */
const SUPERSEDED_RETRY_MS = 250;

export interface SessionManager {
  /**
   * Exchanges the HttpOnly session cookie for a new in-memory access token. Concurrent callers share one
   * request. Resolves false when there is no live session (the person must sign in).
   */
  refresh(): Promise<boolean>;
  /** Throws an ApiError carrying the API's refusal (wrong password, locked, unverified, suspended). */
  signIn(email: string, password: string): Promise<SignInStep>;
  /** Finishes sign-in with an authenticator or recovery code. Throws the API's refusal. */
  verifyMfa(challenge: MfaChallenge, code: string): Promise<void>;
  /** Staff: begins setting up an authenticator app as part of signing in. */
  startMfaSetUp(challenge: MfaChallenge): Promise<MfaSetup>;
  /** Staff: confirms the app with a code; signs in and returns the recovery codes (shown once). */
  confirmMfaSetUp(challenge: MfaChallenge, code: string): Promise<string[]>;
  /** Ends this device's session. Never throws: the local token is cleared whatever the network does. */
  signOut(): Promise<void>;
  /** The signed-in person, from GET /auth/me (roles and permissions read fresh by the API). */
  loadSession(): Promise<Session>;
}

const KNOWN_SURFACES: readonly Surface[] = ['learn', 'family', 'teach', 'staff', 'account'];

export function toSession(me: MeResponse): Session {
  return {
    user: { id: me.user.id, displayName: me.user.displayName, email: me.user.email },
    roles: me.roles,
    permissions: me.permissions,
    surfaces: me.surfaces.filter((s): s is Surface => (KNOWN_SURFACES as string[]).includes(s)),
    mfa: { enabled: me.mfa.enabled, staffAccessNeedsSetUp: me.mfa.staffAccessNeedsSetUp },
    profilesToComplete: me.profilesToComplete.filter(
      (p): p is ProfileKind => p === 'learner' || p === 'guardian'
    ),
    // Only the documents everyone accepts are ever pending; the teacher agreement is accepted in the Teacher Arena.
    pendingAgreements: me.pendingAgreements.flatMap((a) =>
      a.kind === 'Terms' || a.kind === 'Privacy'
        ? [
            {
              kind: a.kind,
              version: Number(a.version),
              title: a.title,
              changeSummary: a.changeSummary,
            },
          ]
        : []
    ),
  };
}

/**
 * Owns the browser side of ADR 0007: the access token lives only in memory (tokenStore) and is renewed
 * from the cookie before it expires; the refresh token itself is never visible to JavaScript.
 */
export function createSessionManager(
  apiOrigin: string,
  fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args)
): SessionManager {
  const base = apiOrigin.replace(/\/+$/, '');
  let inFlight: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function post(path: string, body?: unknown): Promise<Response> {
    try {
      return await fetchImpl(`${base}${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw networkError();
    }
  }

  function schedule(expiresAt: string) {
    if (timer) clearTimeout(timer);
    const delay = Math.max(new Date(expiresAt).getTime() - Date.now() - REFRESH_AHEAD_MS, 5_000);
    timer = setTimeout(() => void manager.refresh(), delay);
  }

  function clear() {
    if (timer) clearTimeout(timer);
    timer = null;
    tokenStore.clear();
  }

  async function accept(response: Response) {
    const token = (await response.json()) as AccessTokenResponse;
    tokenStore.set(token.accessToken);
    schedule(token.expiresAt);
  }

  async function refreshOnce(allowRetry: boolean): Promise<boolean> {
    let response: Response;
    try {
      response = await post('/api/v1/auth/refresh');
    } catch {
      // Offline: keep whatever token we have; the next request or timer tries again.
      return tokenStore.get() !== null;
    }

    if (response.ok) {
      await accept(response);
      return true;
    }

    const error = await apiErrorFromResponse(response);
    if (allowRetry && error.code === 'auth.refresh_superseded') {
      // Another tab refreshed a moment ago and the browser now holds its newer cookie.
      await new Promise((resolve) => setTimeout(resolve, SUPERSEDED_RETRY_MS));
      return refreshOnce(false);
    }

    clear();
    return false;
  }

  const manager: SessionManager = {
    refresh() {
      inFlight ??= refreshOnce(true).finally(() => {
        inFlight = null;
      });
      return inFlight;
    },

    async signIn(email, password) {
      const response = await post('/api/v1/auth/sign-in', { email, password });
      if (!response.ok) {
        throw await apiErrorFromResponse(response);
      }
      if (response.status === 202) {
        return { kind: 'secondStep', challenge: (await response.json()) as MfaChallenge };
      }
      await accept(response);
      return { kind: 'signedIn' };
    },

    async verifyMfa(challenge, code) {
      const response = await post('/api/v1/auth/mfa/verify', {
        challengeToken: challenge.challengeToken,
        code,
      });
      if (!response.ok) {
        throw await apiErrorFromResponse(response);
      }
      await accept(response);
    },

    async startMfaSetUp(challenge) {
      const response = await post('/api/v1/auth/mfa/setup', {
        challengeToken: challenge.challengeToken,
      });
      if (!response.ok) {
        throw await apiErrorFromResponse(response);
      }
      return (await response.json()) as MfaSetup;
    },

    async confirmMfaSetUp(challenge, code) {
      const response = await post('/api/v1/auth/mfa/setup/confirm', {
        challengeToken: challenge.challengeToken,
        code,
      });
      if (!response.ok) {
        throw await apiErrorFromResponse(response);
      }
      const body = (await response.json()) as EnrolledSignInResponse;
      tokenStore.set(body.accessToken);
      schedule(body.expiresAt);
      return body.recoveryCodes;
    },

    async signOut() {
      try {
        await post('/api/v1/auth/sign-out');
      } catch {
        // Offline: the server session lapses on its own; locally we are signed out either way.
      } finally {
        clear();
      }
    },

    async loadSession() {
      const token = tokenStore.get();
      let response: Response;
      try {
        response = await fetchImpl(`${base}/api/v1/auth/me`, {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
      } catch {
        throw networkError();
      }
      if (!response.ok) {
        throw await apiErrorFromResponse(response);
      }
      return toSession((await response.json()) as MeResponse);
    },
  };

  return manager;
}
