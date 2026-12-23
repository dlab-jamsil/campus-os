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

  const url = new URL(request.url);
  const reject = status => new Response(null, { status, headers: noStore });
  const individual = url.pathname.startsWith(path + "/link-");
  if (!action && !individual) return { request };
  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin ||
      url.search || request.headers.has("upgrade")) return reject(403);
  if (individual) return individualDevice(request, url.pathname, action, reject);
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

// Individual devices never use the common portal's cookie or the link itself.
async function individualDevice(request, pathname, action, reject) {
  if (pathname === path + "/link-codes/resend") return { request };
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return reject(400);
  const aliasPattern = /^[a-f0-9]{64}$/;
  const name = id => cookie + "-link-" + id;
  const serializeDevice = (id, token) =>
    `${name(id)}=${token}; Path=${path}/link-devices/; HttpOnly; Secure; SameSite=Strict; Max-Age=${token ? 2592000 : 0}`;
  const headers = new Headers(request.headers);
  headers.delete("Content-Length");
  headers.delete("X-Parent-Device");
  headers.set("Content-Type", "application/json");
  const forward = body => new Request(request.url, { method: "POST", headers, body: JSON.stringify(body) });
  if (pathname === path + "/link-codes/verify") {
    const { linkToken, challengeToken, code, remember } = input;
    return {
      request: forward({ linkToken, challengeToken, code, remember }),
      remember: remember === true ? (id, token) =>
        aliasPattern.test(id) && keyPattern.test(token) && token !== linkToken
          ? { individual: true, id, value: serializeDevice(id, token) } : null : undefined,
    };
  }
  const forget = pathname === path + "/link-devices/forget";
  if (!forget && pathname !== path + "/link-devices/session") return reject(400);
  if (!aliasPattern.test(action)) return reject(401);
  const prefix = name(action) + "=";
  const deviceToken = request.headers.get("Cookie")?.split(/;\s*/).find(pair => pair.startsWith(prefix))?.slice(prefix.length);
  if (!deviceToken || !keyPattern.test(deviceToken)) return reject(401);
  if (!forget && input.linkToken !== undefined && !keyPattern.test(input.linkToken)) return reject(400);
  return {
    request: forward(forget ? { deviceToken } : { deviceToken, linkToken: input.linkToken }),
    clear: forget ? serializeDevice(action, "") : undefined,
  };
}
