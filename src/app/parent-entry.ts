import { readStoredParentLink, storeParentLink } from "../entities/parent/link-storage";

/** Read before router creation or when a new link arrives. */
export function readParentEntry(location: Pick<Location, "pathname" | "hash" | "search">, history: Pick<History, "replaceState" | "state">) {
  if (!/^\/parent(?:\/|$)/.test(location.pathname)) return null;
  const fields = new URLSearchParams(location.hash.slice(1));
  // An unsupported query key must never fall back to another child's stored link.
  const queryKey = new URLSearchParams(location.search).has("key");
  const key = fields.has("key") ? fields.get("key") : queryKey ? null : readStoredParentLink();
  // Remove all incoming query/fragment fields, including unsupported student selectors.
  history.replaceState(history.state, "", location.pathname);
  const token = key && /^[A-Za-z0-9_-]{43}$/.test(key) ? key : null;
  storeParentLink(token);
  return token;
}
