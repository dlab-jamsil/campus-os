import { readStoredParentLink, storeParentLink } from "../entities/parent/link-storage";

/** Read before router creation or when a new link arrives. */
export function readParentEntry(location: Pick<Location, "pathname" | "hash" | "search">, history: Pick<History, "replaceState" | "state">) {
  if (!/^\/parent(?:\/|$)/.test(location.pathname)) return null;
  const fields = new URLSearchParams(location.hash.slice(1));
  const key = fields.has("key") ? fields.get("key") : readStoredParentLink();
  // Remove all incoming query/fragment fields, including unsupported student selectors.
  history.replaceState(history.state, "", location.pathname);
  const token = key && /^[A-Za-z0-9_-]{43}$/.test(key) ? key : null;
  storeParentLink(token);
  return token;
}
