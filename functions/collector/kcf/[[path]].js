const OFFICIAL_ORIGIN = "https://kcf.or.kr";
const ROUTE_PREFIX = "/collector/kcf/";
const MAX_RESPONSE_BYTES = 1_000_000;
const ALLOWED_TYPES = new Set(["text/plain", "text/html", "application/xhtml+xml"]);

export const resolveKcfTarget = (requestUrl) => {
  const incoming = new URL(requestUrl);
  if (!incoming.pathname.startsWith(ROUTE_PREFIX)) throw new Error("Unsupported relay route.");
  const route = incoming.pathname.slice(ROUTE_PREFIX.length);
  const target = new URL(OFFICIAL_ORIGIN);

  if (route === "robots.txt" && !incoming.search) {
    target.pathname = "/robots.txt";
    return target;
  }
  if (route === "notices") {
    const params = [...incoming.searchParams.entries()];
    if (params.length > 1 || (params.length === 1 && params[0][0] !== "page")) throw new Error("Unsupported notice query.");
    const page = incoming.searchParams.get("page") ?? "1";
    if (!/^[1-3]$/.test(page)) throw new Error("Unsupported notice page.");
    target.pathname = "/84";
    if (page !== "1") target.searchParams.set("page", page);
    return target;
  }
  const notice = /^notice\/(\d{1,18})$/.exec(route);
  if (notice && !incoming.search) {
    target.pathname = "/84/";
    target.searchParams.set("bmode", "view");
    target.searchParams.set("idx", notice[1]);
    return target;
  }
  throw new Error("Unsupported relay route.");
};

async function readLimitedBody(upstream) {
  if (Number(upstream.headers.get("content-length")) > MAX_RESPONSE_BYTES) {
    await upstream.body?.cancel();
    return null;
  }
  if (!upstream.body) return new Uint8Array();
  const reader = upstream.body.getReader();
  const buffer = new Uint8Array(MAX_RESPONSE_BYTES);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, size);
      if (value.byteLength > MAX_RESPONSE_BYTES - size) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

export const relayKcfRequest = async (request, requestFetch = fetch) => {
  if (request.method !== "GET") return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
  let target;
  try {
    target = resolveKcfTarget(request.url);
  } catch {
    return new Response("Not Found", { status: 404 });
  }
  const upstream = await requestFetch(target, {
    headers: {
      Accept: "text/html,application/xhtml+xml,text/plain",
      "Accept-Language": "ko-KR,ko;q=0.9",
      "User-Agent": "CampusOS-ContestCollector/1.0",
    },
    redirect: "manual",
  });
  const contentType = (upstream.headers.get("content-type") ?? "").split(";", 1)[0].trim().toLowerCase();
  if (!upstream.ok || !ALLOWED_TYPES.has(contentType)) {
    await upstream.body?.cancel();
    const status = upstream.status >= 400 ? upstream.status : 502;
    return new Response("Official source unavailable", { status });
  }
  const body = await readLimitedBody(upstream);
  if (body === null) return new Response("Official source response too large", { status: 502 });
  return new Response(body, {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=300",
      "Content-Type": upstream.headers.get("content-type") ?? contentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "Content-Disposition": "attachment",
    },
  });
};

export const onRequest = ({ request }) => relayKcfRequest(request);
