const cookie = "__Host-campus-student";
const attributes = "; Path=/; HttpOnly; Secure; SameSite=Strict";
const valid = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
async function digest(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

// Only the campus host holds credentials. Studio receives a scoped student identity.
export async function studentSession(request, env, upstream) {
  const url = new URL(request.url);
  const action = url.pathname.split("/").pop();
  const origin = request.headers.get("Origin");
  const studio = origin === env.STUDIO_ORIGIN && ["studio", "logout", "progress"].includes(action);
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  const reply = (status, data) => data ? Response.json(data, { status, headers }) : new Response(null, { status, headers });
  if (url.origin !== env.CAMPUS_ORIGIN || url.protocol !== "https:" || !origin ||
      request.headers.get("Sec-Fetch-Site") === "cross-site" ||
      !(studio && origin.startsWith("https://") || origin === url.origin && !["studio", "progress"].includes(action))) return reply(403);
  if (studio) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Allow-Methods", "POST");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
  }
  if (request.method === "OPTIONS") return reply(204);
  if (request.method !== "POST" || request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return reply(403);
  const current = request.headers.get("Cookie")?.split(/;\s*/).find(item => item.startsWith(cookie + "="))?.slice(cookie.length + 1);
  const body = await request.json().catch(() => null);
  if (!body) return reply(400);
  const post = (op, refreshToken) => upstream("/auth/browser/" + op, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken }),
  });
  const sessionId = valid(current) ? await digest("session:" + current) : null;
  if (action === "logout") {
    if ((studio || body.sessionId) && sessionId && body.sessionId !== sessionId) return reply(409);
    if (sessionId && !(await post("logout", current)).ok) return reply(502);
    headers.set("Set-Cookie", cookie + "=" + attributes + "; Max-Age=0");
    return reply(204);
  }
  if (action === "start") {
    if (!valid(body.refreshToken)) return reply(400);
    const start = await post("start", body.refreshToken);
    if (!start.ok) return reply(start.status === 401 ? 401 : 502);
    const { browserToken } = await start.json();
    if (!valid(browserToken)) return reply(502);
    if (sessionId && !(await post("logout", current)).ok) return reply(502);
    headers.set("Set-Cookie", cookie + "=" + browserToken + attributes);
    return reply(200, { sessionId: await digest("session:" + browserToken) });
  }
  if (action === "progress" && (!sessionId || body.sessionId !== sessionId)) return reply(401);
  if (!sessionId) return reply(204);
  const result = await post("resume", current);
  if (result.status === 401) return reply(204);
  if (!result.ok) return reply(502);
  const { accessToken } = await result.json();
  if (!accessToken) return reply(502);
  if (!studio) return reply(200, { sessionId, accessToken });
  const opts = { headers: { Authorization: "Bearer " + accessToken } };
  const access = await upstream("/integrations/ai-studio", opts);
  if (!access.ok) return reply(access.status === 401 ? 204 : 502);
  const policy = await access.json();
  if (!policy.allowed || policy.origin !== origin) return reply(204);
  if (action === "progress") {
    const save = Object.hasOwn(body, "snapshot");
    if (save && (!Number.isSafeInteger(body.revision) || body.revision < 0 || !body.snapshot)) return reply(400);
    const payload = save ? JSON.stringify({ revision: body.revision, snapshot: body.snapshot }) : undefined;
    if (payload && new TextEncoder().encode(payload).length > 1050000) return reply(413);
    const progress = await upstream("/integrations/ai-studio/progress", {
      method: save ? "PUT" : "GET", headers: { ...opts.headers, "Content-Type": "application/json" }, body: payload,
    });
    if (!progress.ok) return reply([400, 401, 403, 409, 413].includes(progress.status) ? progress.status : 502);
    const { revision, snapshot } = await progress.json();
    if (!Number.isSafeInteger(revision) || revision < 0) return reply(502);
    return reply(200, { revision, snapshot });
  }
  const account = await upstream("/accounts/me", opts);
  if (!account.ok) return reply(account.status === 401 ? 204 : 502);
  const { campusId, id, studentId, displayName, role } = await account.json();
  if (role !== "STUDENT" || ![campusId, id, studentId].every(n => Number.isSafeInteger(n) && n > 0)
      || typeof displayName !== "string" || !displayName.trim()) return reply(502);
  return reply(200, { id: await digest([url.origin, campusId, id, studentId].join(":")), name: displayName.trim(), sessionId });
}
