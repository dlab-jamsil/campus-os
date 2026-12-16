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

export function rememberChild(id: string, name: string) {
  const chars = Array.from(name.trim());
  const label = chars.length < 2 ? "*" : chars.length === 2 ? chars[0] + "*" : chars[0] + "*".repeat(chars.length - 2) + chars[chars.length - 1];
  const children = rememberedChildren().filter(child => child.id !== id);
  children.unshift({ id, label, until: Date.now() + 30 * 86400000 });
  try { localStorage.setItem(deviceKey, JSON.stringify(children.slice(0, 6))); } catch { /* Private browsing */ }
}

export function forgetChildren() {
  try { localStorage.removeItem(deviceKey); } catch { /* Private browsing */ }
  storeParentLink(null);
}
