import { expect, test } from "@playwright/test";
import { createApiClient } from "../../src/shared/api/api-client";
import { uploadLessonAttachment } from "../../src/entities/lesson/api/lesson-material-repository";
import { isLessonMedia, loadLessonMedia } from "../../src/entities/lesson/api/lesson-media-repository";

for (const type of ["video/quicktime", "", "application/octet-stream"]) test(`MOV ${type || "빈 MIME"}는 업로드·완료에서 QuickTime 형식을 유지한다`, async () => {
  const file = new File(["synthetic-mov"], "화면 기록.MOV", { type });
  const requests: { path: string; contentType: string | null; body: string }[] = [];
  const client = createApiClient({ baseUrl: "https://api.example", fetch: async (url, options) => {
    const request = new Request(url, options);
    requests.push({ path: new URL(request.url).pathname, contentType: request.headers.get("Content-Type"), body: await request.text() });
    if (request.url.endsWith("/content")) return new Response(null, { status: 204 });
    const completed = request.url.endsWith("/complete");
    return Response.json({ id: 701, originalFileName: file.name, contentType: "video/quicktime", sizeBytes: file.size,
      status: completed ? "COMPLETED" : "PENDING", uploadUrl: completed ? null : "/api/v1/lesson-attachment-uploads/701/content",
      uploadMethod: completed ? null : "PUT", requiredHeaders: completed ? {} : { "Content-Type": "video/quicktime" }, expiresAt: "2099-01-01T00:00:00Z" });
  } });
  await expect(uploadLessonAttachment(client, file)).resolves.toMatchObject({ uploadId: "701", contentType: "video/quicktime" });
  expect(JSON.parse(requests[0].body)).toMatchObject({ originalFileName: file.name, contentType: "video/quicktime" });
  expect(requests[1]).toMatchObject({ contentType: "video/quicktime", body: "synthetic-mov" });
});

test("MOV 확장자로 실행 파일 MIME이나 크기 제한을 우회하지 않는다", async () => {
  let requests = 0;
  const client = createApiClient({ baseUrl: "https://api.example", fetch: async () => { requests++; throw new Error("must not request"); } });
  for (const file of [new File(["x"], "script.mov", { type: "application/javascript" }), new File(["x"], "unknown.bin")]) {
    await expect(uploadLessonAttachment(client, file)).rejects.toThrow("지원하지 않는 파일 형식");
  }
  await expect(uploadLessonAttachment(client, new File([new Uint8Array(50 * 1024 * 1024 + 1)], "large.mov", { type: "video/quicktime" }))).rejects.toThrow("50MiB");
  expect(requests).toBe(0);
});

test("QuickTime 미디어는 인증된 조회 결과로 본문에 표시한다", async () => {
  const client = createApiClient({ baseUrl: "https://api.example", fetch: async () => Response.json({ url: "https://storage.example/movie.mov", contentType: "video/quicktime" }) });
  expect(isLessonMedia("video/quicktime")).toBe(true);
  await expect(loadLessonMedia(client, "701", new AbortController().signal)).resolves.toEqual({ url: "https://storage.example/movie.mov", contentType: "video/quicktime" });
});
