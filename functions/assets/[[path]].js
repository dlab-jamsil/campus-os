/** ASSETS.fetch applies Pages redirects, including the SPA fallback. Never let
 * that fallback masquerade as a missing build asset, even for HEAD requests. */
export async function onRequest({ request, env }) {
  const response = await env.ASSETS.fetch(request);
  const type = response.headers.get("content-type") ?? "";
  if (response.status === 404 || /text\/html|application\/xhtml\+xml/i.test(type)) {
    return new Response(request.method === "HEAD" ? null : "Not found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-cache");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
