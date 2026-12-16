// Only the same-origin edge can substitute a remembered link. Never forward the
// browser's cookie jar or expose a remembered key to the client.
const cookie = "__Secure-campus-parent";
const path = "/api/v1/parent";
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const noStore = { "Cache-Control": "no-store" };
const serialize = keys => `${cookie}=${keys.join(".")}; Path=${path}/; HttpOnly; Secure; SameSite=Strict; Max-Age=${keys.length ? 2592000 : 0}`;

async function idFor(key) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function parentDevice(request) {
  const action = request.headers.get("X-Parent-Device");
  if (!action) return { request };
  const url = new URL(request.url);
  const reject = status => new Response(null, { status, headers: noStore });
  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin ||
      url.search || request.headers.has("upgrade")) return reject(403);
  if (action === "forget" && url.pathname === path + "/forget") {
    return new Response(null, { status: 204, headers: { ...noStore, "Set-Cookie": serialize([]) } });
  }
  const verify = url.pathname === path + "/verify";
  if (!verify && url.pathname !== path + "/challenges") return reject(400);
  const raw = request.headers.get("Cookie")?.split(/;\s*/).find(pair => pair.startsWith(cookie + "="));
  const keys = [];
  for (const item of raw?.slice(cookie.length + 1).split(".").slice(0, 6) ?? []) {
    if (keyPattern.test(item)) keys.push({ id: await idFor(item), key: item });
    else if (/^[a-f0-9]{64}~[A-Za-z0-9_-]{43}$/.test(item)) keys.push({ id: item.slice(0, 64), key: item.slice(65) });
  }
  const headers = new Headers(request.headers);
  headers.delete("X-Parent-Device");
  headers.delete("Content-Length");
  headers.set("Content-Type", "application/json");
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return reject(400);
  let linkToken, remember;
  if (action === "remember") {
    if (!verify || typeof input.linkToken !== "string" || !keyPattern.test(input.linkToken)) return reject(400);
    linkToken = input.linkToken;
    const fallback = await idFor(linkToken);
    remember = alias => {
      const id = /^[a-f0-9]{64}$/.test(alias) ? alias : fallback;
      const other = keys.filter(entry => entry.id !== id && entry.key !== linkToken);
      return { id, value: serialize([{ id, key: linkToken }, ...other].slice(0, 6).map(entry => entry.id + "~" + entry.key)) };
    };
  } else {
    linkToken = keys.find(entry => entry.id === action)?.key;
    if (!linkToken) return reject(401);
  }
  const body = verify ? { linkToken, challengeToken: input.challengeToken, phoneLast4: input.phoneLast4 } : { linkToken };
  return { request: new Request(request.url, { method: "POST", headers, body: JSON.stringify(body) }), remember };
}
