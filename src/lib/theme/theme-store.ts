/**
 * Light/dark preference for the signed-in surfaces (brand §3.5), as a tiny external store so React reads it
 * with useSyncExternalStore (no setState-in-effect, no hydration mismatch: the server always renders light).
 * Stored per device in localStorage as a convenience; unavailable storage falls back to the system setting.
 */

export type Theme = 'light' | 'dark';

const KEY = 'phronesis.theme';
const listeners = new Set<() => void>();

function stored(): Theme | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

export const themeStore = {
  get(): Theme {
    return (
      stored() ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    );
  },
  getServer(): Theme {
    return 'light';
  },
  set(theme: Theme): void {
    try {
      window.localStorage.setItem(KEY, theme);
    } catch {
      // Not persisted; still applied for this visit via the listeners below.
    }
    document.documentElement.dataset.theme = theme;
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', listener);
    window.addEventListener('storage', listener);
    return () => {
      listeners.delete(listener);
      media.removeEventListener('change', listener);
      window.removeEventListener('storage', listener);
    };
  },
};
