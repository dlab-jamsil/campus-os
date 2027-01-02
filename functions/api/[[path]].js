import { studentSession } from "../../functions-lib/student-session.js";
import { parentDevice } from "../../functions-lib/parent-device.js";

const REQUEST_HEADERS_NOT_FORWARDED = [
  "cf-access-jwt-assertion",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "connection",
  "content-length",
  "cookie",
  "host",
  "origin",
  "referer",
  "transfer-encoding",
  "upgrade",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
];

export const parseCloudRunOrigin = (rawOrigin) => {
  const value = rawOrigin?.trim();
  if (!value) {
    throw new Error("CLOUD_RUN_API_ORIGIN is required.");
  }

  let origin;
  try {
    origin = new URL(value);
  } catch {
    throw new Error("CLOUD_RUN_API_ORIGIN must be an absolute URL.");
  }

  if (origin.protocol !== "https:") {
    throw new Error("CLOUD_RUN_API_ORIGIN must use HTTPS.");
  }
  if (origin.username || origin.password || origin.search || origin.hash) {
    throw new Error("CLOUD_RUN_API_ORIGIN must not include credentials, a query, or a fragment.");
  }
  if (origin.pathname !== "/") {
    throw new Error("CLOUD_RUN_API_ORIGIN must be an origin without an /api path.");
  }

  return origin.origin;
};

export const createCloudRunRequest = (request, rawOrigin, proxySharedSecret) => {
  const incomingUrl = new URL(request.url);
  if (incomingUrl.pathname !== "/api" && !incomingUrl.pathname.startsWith("/api/")) {
    throw new Error("The Cloud Run proxy only accepts /api requests.");
  }

  const targetUrl = new URL(parseCloudRunOrigin(rawOrigin));
  targetUrl.pathname = incomingUrl.pathname;
  targetUrl.search = incomingUrl.search;

  const targetRequest = new Request(targetUrl, request);
  // Never trust client-supplied proxy credentials or client IP assertions.
  targetRequest.headers.delete("X-Campus-Client-IP");
  targetRequest.headers.delete("X-Campus-Proxy-Secret");
  const websocketUpgrade = request.headers.get("upgrade")?.toLowerCase() === "websocket";
  for (const header of REQUEST_HEADERS_NOT_FORWARDED) {
    if (websocketUpgrade && (header === "origin" || header === "upgrade")) continue;
    targetRequest.headers.delete(header);
  }

  const clientIp = request.headers.get("cf-connecting-ip");
  if (proxySharedSecret && clientIp) {
    targetRequest.headers.set("X-Campus-Client-IP", clientIp);
    targetRequest.headers.set("X-Campus-Proxy-Secret", proxySharedSecret);
  }

  return targetRequest;
};

export const proxyCloudRunRequest = async (request, rawOrigin, requestFetch = fetch, proxySharedSecret) => {
  const incoming = new URL(request.url);
  const isParent = /^\/api\/v1\/parent(?:\/|-links(?:\/|$)|$)/.test(incoming.pathname);
  const origin = request.headers.get("Origin");
  if (isParent && ((origin && origin !== incoming.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site")) {
    return Response.json({ message: "Origin is not allowed." }, { status: 403, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }
  const device = isParent ? await parentDevice(request) : { request };
  if (device instanceof Response) return device;
  request = device.request;
  const isAttachmentDownload = request.method === "GET" && /^\/api\/v1\/lesson-attachment-files\/[1-9][0-9]{0,17}\/content$/.test(new URL(request.url).pathname);
  const upstreamRequest = createCloudRunRequest(request, rawOrigin, proxySharedSecret);
  let upstreamResponse = await requestFetch(isAttachmentDownload || isParent ? new Request(upstreamRequest, { redirect: "manual" }) : upstreamRequest);
  if (isParent && upstreamResponse.status >= 300 && upstreamResponse.status < 400) {
    await upstreamResponse.body?.cancel();
    throw new Error("Unexpected parent API redirect.");
  }
  // The authenticated API authorizes this exact file before issuing a short-lived storage URL.
  // Relay its bytes on the same origin; never forward the LMS token or cookies to storage.
  if (isAttachmentDownload && upstreamResponse.status === 302) {
    const target = new URL(upstreamResponse.headers.get("location") ?? "");
    const allowedHost = /^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(target.hostname) || target.hostname === "storage.googleapis.com";
    if (target.protocol !== "https:" || target.port || target.username || target.password || target.hash || !allowedHost) throw new Error("Unsupported attachment storage redirect.");
    await upstreamResponse.body?.cancel();
    upstreamResponse = await requestFetch(new Request(target, { method: "GET", redirect: "manual", credentials: "omit" }));
    // Workers supports manual redirects. Only the API may choose the storage destination.
    if (upstreamResponse.status >= 300 && upstreamResponse.status < 400) {
      await upstreamResponse.body?.cancel();
      throw new Error("Unexpected redirect from attachment storage.");
    }
  }
  if (request.headers.get("upgrade")?.toLowerCase() === "websocket") return upstreamResponse;
  const responseHeaders = new Headers(upstreamResponse.headers);
  responseHeaders.set("Cache-Control", "no-store");
  if (isParent) {
    responseHeaders.set("Referrer-Policy", "no-referrer");
    responseHeaders.delete("Set-Cookie");
    const deviceToken = responseHeaders.get("X-Parent-Device");
    responseHeaders.delete("X-Parent-Device");
    const alias = responseHeaders.get("X-Parent-Child");
    responseHeaders.delete("X-Parent-Child");
    if (device.remember && upstreamResponse.status === 200) {
      const saved = device.remember(alias, deviceToken);
      if (saved) {
        responseHeaders.set("Set-Cookie", saved.value);
        responseHeaders.set(saved.individual ? "X-Parent-Child" : "X-Parent-Device", saved.id);
      }
    }
    if (device.clear && upstreamResponse.status === 204) {
      responseHeaders.set("Set-Cookie", device.clear);
    }
    for (const name of [...responseHeaders.keys()]) if (name.startsWith("access-control-")) responseHeaders.delete(name);
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
};

export const onRequest = async ({ request, env }) => {
  try {
    if (/^\/api\/v1\/student-session\/(start|resume|studio|progress|logout)$/.test(new URL(request.url).pathname)) {
      return await studentSession(request, env, (path, init) => {
        const target = new Request(new URL("/api/v1" + path, request.url), init);
        const ip = request.headers.get("cf-connecting-ip");
        if (ip) target.headers.set("cf-connecting-ip", ip);
        const upstream = createCloudRunRequest(target, env.CLOUD_RUN_API_ORIGIN, env.CAMPUS_PROXY_SHARED_SECRET);
        return fetch(new Request(upstream, { redirect: "manual" }));
      });
    }
    return await proxyCloudRunRequest(request, env.CLOUD_RUN_API_ORIGIN, fetch, env.CAMPUS_PROXY_SHARED_SECRET);
  } catch {
    return Response.json(
      { message: "API proxy is unavailable." },
      {
        status: 502,
        headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
      },
    );
  }
};
