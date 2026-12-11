const storageKey = "campus-os.parent.link-token";

export function readStoredParentLink(): string | null {
  try { return sessionStorage.getItem(storageKey); }
  catch { return null; }
}

export function storeParentLink(token: string | null) {
  try {
    if (token) sessionStorage.setItem(storageKey, token);
    else sessionStorage.removeItem(storageKey);
  } catch { /* Storage can be unavailable; the current in-memory flow still works. */ }
}
