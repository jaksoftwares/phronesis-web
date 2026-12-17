/**
 * The access token lives only in memory (target architecture §4.4): never in localStorage, sessionStorage
 * or a readable cookie, so injected scripts cannot lift it from storage. A page reload loses it by design;
 * the session is restored from the HttpOnly refresh cookie via /auth/refresh (Phase 2).
 */

type Listener = (token: string | null) => void;

let accessToken: string | null = null;
const listeners = new Set<Listener>();

export const tokenStore = {
  get(): string | null {
    return accessToken;
  },

  set(token: string | null): void {
    accessToken = token;
    listeners.forEach((listener) => listener(token));
  },

  clear(): void {
    tokenStore.set(null);
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
