/**
 * For document-lifetime IndexedDB stores. Clearing or replacing the local preferences in
 * another tab invalidates this tab's permission, even if a restore writes the same flag back.
 * A later opt-in elsewhere must never implicitly save this tab's in-memory work.
 */
export function deviceConsent(key: string, enabled: string, onRevoked: () => void) {
  let revision = 0;

  function read(): boolean {
    try { return localStorage.getItem(key) === enabled; } catch { return false; }
  }

  function write(on: boolean) {
    revision++;
    try {
      if (on) localStorage.setItem(key, enabled);
      else localStorage.removeItem(key);
    } catch { /* A blocked opt-in also fails the read before any write. */ }
  }

  function revoke() {
    revision++;
    onRevoked();
  }

  // Check both sides of an async operation. A storage event can still be queued when
  // an edit runs, and an earlier completion must not publish a stale success or error.
  function active(start: number): boolean {
    if (start !== revision) return false;
    if (read()) return true;
    revoke();
    return false;
  }

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === null || (event.key === key && event.newValue !== enabled)) revoke();
    });
    window.addEventListener("pageshow", () => { if (!read()) revoke(); });
  }

  return { read, write, active, get revision() { return revision; } };
}
