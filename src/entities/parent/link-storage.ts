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

const deviceKey = "campus-os.parent.devices";
type Child = { id: string; label: string; until: number };
export function rememberedChildren(): Child[] {
  try {
    const children: Child[] = JSON.parse(localStorage.getItem(deviceKey) || "[]");
    return children.filter(child => /^[a-f0-9]{64}$/.test(child.id) && typeof child.label === "string" && child.until > Date.now()).slice(0, 6);
  } catch { return []; }
}

function maskedName(name: string) {
  const chars = Array.from(name.trim());
  return chars.length < 2 ? "*" : chars.length === 2 ? chars[0] + "*" : chars[0] + "*".repeat(chars.length - 2) + chars[chars.length - 1];
}

export function rememberChild(id: string, name: string) {
  const label = maskedName(name);
  const children = rememberedChildren().filter(child => child.id !== id);
  children.unshift({ id, label, until: Date.now() + 30 * 86400000 });
  try { localStorage.setItem(deviceKey, JSON.stringify(children.slice(0, 6))); } catch { /* Private browsing */ }
}

export function forgetChildren() {
  try { localStorage.removeItem(deviceKey); } catch { /* Private browsing */ }
  storeParentLink(null);
}

const individualKey = "campus-os.parent.individual";
type Individual = Child & { scope: string };
export function individualChildren(): Individual[] {
  try {
    const items: Individual[] = JSON.parse(localStorage.getItem(individualKey) || "[]");
    return items.filter(item => /^[a-f0-9]{64}$/.test(item.scope) && /^[a-f0-9]{64}$/.test(item.id) && typeof item.label === "string" && item.until > Date.now()).slice(0, 6);
  } catch { return []; }
}
export function updateIndividual(id: string, scope?: string, name?: string) {
  const items = individualChildren().filter(item => item.id !== id);
  if (scope) items.unshift({ id, scope, label: name ? maskedName(name) : "자녀", until: Date.now() + 30 * 86400000 });
  try { localStorage.setItem(individualKey, JSON.stringify(items.slice(0, 6))); } catch { /* Private browsing */ }
}
export async function linkScope(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
