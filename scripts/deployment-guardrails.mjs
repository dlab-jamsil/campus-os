import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

import {
  createCloudRunRequest,
  onRequest,
  parseCloudRunOrigin,
  proxyCloudRunRequest,
} from "../functions/api/[[path]].js";
import { relayKcfRequest, resolveKcfTarget } from "../functions/collector/kcf/[[path]].js";
import { onRequest as assetRequest } from "../functions/assets/[[path]].js";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const nodeVersion = await readFile(new URL("../.node-version", import.meta.url), "utf8");
const redirects = await readFile(new URL("../public/_redirects", import.meta.url), "utf8");
const headers = await readFile(new URL("../public/_headers", import.meta.url), "utf8");

await assert.rejects(
  readFile(new URL("../vercel.mjs", import.meta.url), "utf8"),
  (error) => error?.code === "ENOENT",
  "The retired Vercel configuration must not be restored.",
);

assert.equal(packageJson.engines?.node, "24.x", "package.json must pin the Node.js build runtime.");
assert.equal(nodeVersion.trim(), "24", ".node-version must select Node.js 24 for Cloudflare Pages.");
assert.match(workflow, /node-version: ["']24["']/, "CI must verify the same Node.js major as Pages.");

// 공개 저장소와 포크 PR은 셀프호스티드 러너에서 실행되면 안 된다. 셀프호스티드를 고를 수 있는 모든 runs-on과
// 셀프호스티드 실패를 이어받는 verify-hosted 조건에 두 판정이 함께 있어야 한다.
const publicRepositoryGuard = "(github.event.repository && github.event.repository.private == false)";
const forkPullRequestGuard = "(github.event.pull_request && github.event.pull_request.head.repo.full_name != github.repository)";
for (const name of ["ci.yml", "pr-record.yml"]) {
  const source = await readFile(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
  const runnerLines = source.split("\n").filter((line) => /^\s*runs-on:/.test(line));
  assert.ok(runnerLines.length > 0, `${name} must declare runners.`);
  for (const line of runnerLines) {
    if (!line.includes("self-hosted")) continue;
    assert.ok(line.includes(publicRepositoryGuard), `${name}: public repositories must not select self-hosted runners: ${line.trim()}`);
    assert.ok(line.includes(forkPullRequestGuard), `${name}: fork pull requests must not select self-hosted runners: ${line.trim()}`);
    assert.ok(line.includes("&& 'ubuntu-latest' || fromJSON("), `${name}: the guarded condition must choose ubuntu-latest: ${line.trim()}`);
  }
}
assert.ok(workflow.includes(`&& !${publicRepositoryGuard} && !${forkPullRequestGuard}`), "verify-hosted must only retry self-hosted infrastructure failures.");
// privacy-guard 필수 체크는 PR과 main push에서 다른 job과 같은 러너 선택 규칙으로 실행한다.
const privacyGuardJob = /\n  privacy-guard:\n([\s\S]*?)(?=\n  [\w-]+:\n|$)/.exec(workflow)?.[1] ?? "";
assert.ok(/if: github\.event_name == 'pull_request' \|\| \(github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\)/.test(privacyGuardJob), "privacy-guard must run on pull requests and main pushes.");
assert.ok(privacyGuardJob.includes("runs-on: ${{ (vars.CI_USE_GITHUB_HOSTED == 'true' || " + publicRepositoryGuard + " || " + forkPullRequestGuard + ") && 'ubuntu-latest' || fromJSON("), "privacy-guard must use the shared runner selection.");
assert.ok(!/^\s*pull_request_target\s*:/m.test(workflow), "Workflows must not trigger on pull_request_target.");
assert.equal(redirects.trim(), [
  "/* /index.html 200",
].join("\n"), "Public and legacy curriculum entries must resolve through the SPA.");
await assert.rejects(stat(new URL("../public/curriculum-guide", import.meta.url)),
  error => error?.code === "ENOENT", "Retired static curriculum assets must not be published again.");
assert.match(headers, /X-Content-Type-Options: nosniff/, "Static responses must disable MIME sniffing.");
assert.match(headers, /\/assets\/\*/, "Vite fingerprinted assets must have an explicit cache policy.");
assert.match(headers, /\/assets\/\*\s+Cache-Control: no-cache(?:\n|$)/, "Old chunk URLs can return SPA HTML and must not be cached as immutable.");
assert.match(headers, /^\/\*\s+Cache-Control: no-cache/m, "SPA document URLs must revalidate.");
for (const method of ["GET", "HEAD"]) {
  for (const status of [200, 404]) {
    const missing = await assetRequest({ request: new Request("https://campus.pages.dev/assets/old.js", { method }), env: { ASSETS: { fetch: async () => new Response(method === "HEAD" ? null : "<!doctype html>", { status, headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=31536000, immutable" } }) } } });
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get("cache-control"), "no-store");
    assert.equal(missing.headers.get("x-content-type-options"), "nosniff");
    assert.equal(await missing.text(), method === "HEAD" ? "" : "Not found");
  }
}
const existingAsset = await assetRequest({ request: new Request("https://campus.pages.dev/assets/current.js"), env: { ASSETS: { fetch: async () => new Response("export default 1", { headers: { "Content-Type": "application/javascript" } }) } } });
assert.equal(existingAsset.status, 200);
assert.equal(existingAsset.headers.get("content-type"), "application/javascript");
assert.equal(await existingAsset.text(), "export default 1");

assert.equal(parseCloudRunOrigin(" https://example-api.run.app "), "https://example-api.run.app");
assert.throws(() => parseCloudRunOrigin(""), /required/, "A missing Cloud Run origin must fail.");
assert.throws(() => parseCloudRunOrigin("not-a-url"), /absolute URL/, "The origin must be a URL.");
assert.throws(() => parseCloudRunOrigin("http://example.run.app"), /HTTPS/, "Cloud Run must use HTTPS.");
assert.throws(() => parseCloudRunOrigin("https://example.run.app/api"), /without an \/api path/, "The proxy must add the API path exactly once.");
assert.throws(() => parseCloudRunOrigin("https://user:secret@example.run.app"), /credentials/, "Credentials must not be embedded in the origin.");

const sourceRequest = new Request("https://preview.example.pages.dev/api/v1/students?page=2", {
  headers: {
    Authorization: "Bearer access-token",
    Cookie: "CF_Authorization=access-cookie",
    Origin: "https://preview.example.pages.dev",
    "x-forwarded-for": "198.51.100.10",
    "x-request-id": "request-123",
  },
});
const targetRequest = createCloudRunRequest(sourceRequest, "https://example-api.run.app");

assert.equal(targetRequest.url, "https://example-api.run.app/api/v1/students?page=2");
assert.equal(targetRequest.headers.get("authorization"), "Bearer access-token", "LMS authentication must be forwarded.");
assert.equal(targetRequest.headers.get("x-request-id"), "request-123", "Request correlation must be forwarded.");
assert.equal(targetRequest.headers.has("cookie"), false, "Cloudflare Access cookies must not reach Cloud Run.");
assert.equal(targetRequest.headers.has("origin"), false, "The same-origin browser Origin must not create a backend CORS dependency.");
assert.equal(targetRequest.headers.has("x-forwarded-for"), false, "Untrusted forwarding headers must be removed.");

const websocketRequest = new Request("https://preview.example.pages.dev/api/v1/lesson-tutoring/ws?afterRevision=3", {
  headers: {
    Origin: "https://preview.example.pages.dev",
    Upgrade: "websocket",
    "Sec-WebSocket-Protocol": "campus-os-tutoring, campus-os-ticket.one-time-ticket",
  },
});
const websocketTarget = createCloudRunRequest(websocketRequest, "https://example-api.run.app");
assert.equal(websocketTarget.url, "https://example-api.run.app/api/v1/lesson-tutoring/ws?afterRevision=3");
assert.equal(websocketTarget.headers.get("upgrade"), "websocket", "WebSocket upgrades must reach Cloud Run.");
assert.equal(websocketTarget.headers.get("origin"), "https://preview.example.pages.dev", "The backend must verify the WebSocket browser origin.");
assert.equal(websocketTarget.headers.get("sec-websocket-protocol"), "campus-os-tutoring, campus-os-ticket.one-time-ticket", "The one-time ticket subprotocol must reach Cloud Run.");
assert.throws(
  () => createCloudRunRequest(new Request("https://preview.example.pages.dev/students"), "https://example-api.run.app"),
  /only accepts \/api/,
  "The Function must not become an open proxy for SPA routes.",
);

const postRequest = new Request("https://preview.example.pages.dev/api/v1/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ loginId: "smoke", password: "temporary" }),
});
let capturedRequest;
const proxyResponse = await proxyCloudRunRequest(postRequest, "https://example-api.run.app", async (request) => {
  capturedRequest = request;
  return Response.json({ accessToken: "response-token" }, { status: 201, headers: { "x-request-id": "response-123" } });
});

assert.equal(capturedRequest.method, "POST");
assert.deepEqual(await capturedRequest.json(), { loginId: "smoke", password: "temporary" }, "Request bodies must reach Cloud Run unchanged.");
assert.equal(proxyResponse.status, 201, "Cloud Run response status must be preserved.");
assert.equal(proxyResponse.headers.get("x-request-id"), "response-123", "Cloud Run response headers must be preserved.");
assert.equal(proxyResponse.headers.get("cache-control"), "no-store", "Authenticated API responses must not be cached.");
assert.deepEqual(await proxyResponse.json(), { accessToken: "response-token" }, "Cloud Run response bodies must be preserved.");

const websocketResponse = { status: 101, webSocket: {} };
assert.equal(
  await proxyCloudRunRequest(websocketRequest, "https://example-api.run.app", async () => websocketResponse),
  websocketResponse,
  "WebSocket upgrade responses must be returned without rebuilding the response.",
);

const unavailableResponse = await onRequest({
  request: new Request("https://preview.example.pages.dev/api/v1/auth/login"),
  env: {},
});
assert.equal(unavailableResponse.status, 502, "A missing runtime binding must fail without exposing configuration details.");
assert.equal(unavailableResponse.headers.get("cache-control"), "no-store");

assert.equal(resolveKcfTarget("https://campus.example/collector/kcf/robots.txt").href, "https://kcf.or.kr/robots.txt");
assert.equal(resolveKcfTarget("https://campus.example/collector/kcf/notices?page=2").href, "https://kcf.or.kr/84?page=2");
assert.equal(resolveKcfTarget("https://campus.example/collector/kcf/notice/171493723").href, "https://kcf.or.kr/84/?bmode=view&idx=171493723");
assert.throws(() => resolveKcfTarget("https://campus.example/collector/kcf/notices?page=9"), /Unsupported/);
assert.throws(() => resolveKcfTarget("https://campus.example/collector/kcf/notice/1?url=https://example.com"), /Unsupported/);

const relayed = await relayKcfRequest(new Request("https://campus.example/collector/kcf/robots.txt"), async (target, init) => {
  assert.equal(target.href, "https://kcf.or.kr/robots.txt");
  assert.equal(init.redirect, "manual");
  return new Response("User-agent: *\nAllow: /", { headers: { "Content-Type": "text/plain;charset=utf-8" } });
});
assert.equal(relayed.status, 200);
assert.equal(await relayed.text(), "User-agent: *\nAllow: /");
assert.equal(relayed.headers.get("access-control-allow-origin"), null);
assert.equal((await relayKcfRequest(new Request("https://campus.example/collector/kcf/robots.txt", { method: "POST" }))).status, 405);

console.log("Deployment guardrails passed.");

// Authorized lesson files are relayed without sending LMS credentials to object storage.
const attachmentRequest = new Request("https://campus.pages.dev/api/v1/lesson-attachment-files/701/content", { headers: { authorization: "Bearer test-token", cookie: "session=test", "x-request-id": "test-id" } });
const storageUrl = "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/bucket/file?signature=test";
const fileCalls = [];
const fileResponse = await proxyCloudRunRequest(attachmentRequest, "https://example-api.run.app", async request => {
  fileCalls.push(request);
  if (fileCalls.length === 1) return new Response(null, { status: 302, headers: { location: storageUrl } });
  return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "video/quicktime", "content-disposition": "attachment; filename=recording.mov" } });
});
assert.equal(fileCalls[0].headers.get("authorization"), "Bearer test-token");
assert.equal(fileCalls[0].redirect, "manual");
assert.equal(fileCalls[1].url, storageUrl);
assert.equal(fileCalls[1].headers.has("authorization"), false);
assert.equal(fileCalls[1].headers.has("cookie"), false);
assert.equal(fileCalls[1].headers.has("x-request-id"), false);
assert.equal(fileCalls[1].redirect, "manual");
assert.equal(fileCalls[1].credentials, "omit");
assert.deepEqual([...new Uint8Array(await fileResponse.arrayBuffer())], [1, 2, 3]);
assert.equal(fileResponse.headers.get("content-type"), "video/quicktime");
assert.equal(fileResponse.headers.get("cache-control"), "no-store");
for (const status of [301, 302, 303, 307, 308]) {
  const requests = [];
  await assert.rejects(proxyCloudRunRequest(attachmentRequest, "https://example-api.run.app", async request => {
    requests.push(request.url);
    return requests.length === 1
      ? Response.redirect(storageUrl, 302)
      : Response.redirect("https://untrusted.example/file", status);
  }), /Unexpected redirect from attachment storage/);
  assert.deepEqual(requests, ["https://example-api.run.app/api/v1/lesson-attachment-files/701/content", storageUrl]);
}
for (const location of ["http://storage.googleapis.com/file", "https://evil.example/file", "https://storage.googleapis.com.evil.example/file", "https://user:password@storage.googleapis.com/file", "https://storage.googleapis.com:444/file"]) {
  let calls = 0;
  await assert.rejects(proxyCloudRunRequest(attachmentRequest, "https://example-api.run.app", async () => { calls++; return new Response(null, { status: 302, headers: { location } }); }), /Unsupported/);
  assert.equal(calls, 1, "Untrusted storage redirects must not be fetched.");
}
let deniedCalls = 0;
const deniedFile = await proxyCloudRunRequest(attachmentRequest, "https://example-api.run.app", async () => { deniedCalls++; return Response.json({ message: "Forbidden" }, { status: 403 }); });
assert.equal(deniedFile.status, 403); assert.equal(deniedCalls, 1);
let ordinaryCalls = 0;
const ordinaryRedirect = await proxyCloudRunRequest(sourceRequest, "https://example-api.run.app", async () => { ordinaryCalls++; return new Response(null, { status: 302, headers: { location: storageUrl } }); });
assert.equal(ordinaryRedirect.status, 302); assert.equal(ordinaryCalls, 1);
console.log("Attachment download relay checks passed.");

const noticeRequest = new Request("https://campus.example/collector/kcf/notices");
const htmlType = { "Content-Type": "text/html; charset=utf-8" };
const maxBytes = 1_000_000;
const payload = new Uint8Array(maxBytes).fill(65);
const exact = await relayKcfRequest(noticeRequest, async () => new Response(payload, { headers: htmlType }));
assert.equal(exact.status, 200);
assert.equal(exact.headers.get("content-type"), htmlType["Content-Type"]);
assert.equal(exact.headers.get("content-disposition"), "attachment");
assert.match(exact.headers.get("content-security-policy"), /(?:^|;\s*)sandbox(?:;|$)/);
assert.deepEqual(new Uint8Array(await exact.arrayBuffer()), payload);

for (const declaredLength of [undefined, "1", "1000001"]) {
  let reads = 0;
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) {
      reads++;
      assert.ok(reads <= 2, "must stop reading at the limit");
      controller.enqueue(reads === 1 ? payload : Uint8Array.of(66));
    },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const headers = new Headers(htmlType);
  if (declaredLength) headers.set("Content-Length", declaredLength);
  const oversized = await relayKcfRequest(noticeRequest, async () => new Response(stream, { headers }));
  assert.equal(oversized.status, 502);
  assert.equal(cancelled, true);
  assert.equal(reads, declaredLength === "1000001" ? 0 : 2);
}
