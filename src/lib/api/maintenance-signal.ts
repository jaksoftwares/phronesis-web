const EVENT = 'phronesis:maintenance';

/** The API just refused a request because the platform is closed. The notice then checks and shows itself. */
export function announceMaintenance(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

export function onMaintenance(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
