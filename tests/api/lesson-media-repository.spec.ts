import { expect, test } from "@playwright/test";
import { loadLessonMedia } from "../../src/entities/lesson/api/lesson-media-repository";
import { createApiClient } from "../../src/shared/api/api-client";

test("미디어 주소는 인증된 메타데이터로만 조회하고 실행 URL을 거부한다", async () => {
  const requests: string[] = [];
  const client = createApiClient({ baseUrl: "https://api.example", fetch: async (url) => { requests.push(String(url)); return Response.json({ url: "https://storage.example/signed", contentType: "video/mp4", expiresAt: "2099-01-01T00:00:00Z" }); } });
  expect(await loadLessonMedia(client, "15", new AbortController().signal)).toMatchObject({ url: "https://storage.example/signed", contentType: "video/mp4" });
  expect(requests).toEqual(["https://api.example/v1/lesson-attachment-files/15/media"]);
  const unsafe = createApiClient({ baseUrl: "https://api.example", fetch: async () => Response.json({ url: "javascript:alert(1)", contentType: "image/png" }) });
  await expect(loadLessonMedia(unsafe, "15", new AbortController().signal)).rejects.toThrow("안전한 자료 주소");
});

test("로컬 자료 blob은 인증된 content 경로로 읽고 해제하며 오류 본문은 이미지로 처리하지 않는다", async () => {
  const client = createApiClient({ baseUrl: "https://api.example", fetch: async (url) => String(url).endsWith("/media") ? Response.json({ url: null, contentType: "image/png" }) : new Response(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })) });
  const source = await loadLessonMedia(client, "15", new AbortController().signal);
  expect(source.url).toMatch(/^blob:/); source.dispose!();
  const denied = createApiClient({ baseUrl: "https://api.example", fetch: async () => Response.json({ code: "DENIED" }, { status: 403 }) });
  await expect(denied.request("/file", { responseType: "blob" })).rejects.toMatchObject({ status: 403, kind: "forbidden", details: { code: "DENIED" } });
});
