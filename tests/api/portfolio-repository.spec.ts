import { expect, test } from "@playwright/test";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";
import { actOnPortfolio, contentBody, getAllStudentPortfolio, getPortfolio, parsePortfolioWork, reviewPortfolio, savePortfolio } from "../../src/entities/portfolio/api/portfolio-repository";
import { uploadPortfolioMedia } from "../../src/entities/portfolio/api/media-repository";
import { safePortfolioUrl } from "../../src/entities/portfolio/model";
import { filterPortfolioWorks, missingRunEvidence, portfolioFilterCounts, portfolioRunGuides } from "../../src/entities/portfolio/run-guide";
const stamp = "2026-12-03T01:00:00Z";
const wire = { id: 91, studentId: 4, studentName: "학생", courseId: 71, courseName: "Scratch", title: "작품", description: "설명", tool: "SCRATCH", sourceUrl: "https://scratch.mit.edu/projects/123", mediaType: "NONE", mediaUrl: null, mediaAltText: null, uploaderAccountId: 2, uploaderName: "강사", uploadedOnBehalf: true, reviewerAccountId: null, reviewerName: null, status: "DRAFT", featured: false, reviewNote: null, publicComment: null, submittedAt: null, reviewedAt: null, publishedAt: null, version: 0, createdAt: stamp, updatedAt: stamp };
function client(respond: (path: string, options?: ApiRequestOptions) => unknown): AuthenticatedRequester {
  return { async request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> { return { data: await respond(path, options) as T, status: 200, headers: new Headers(), requestId: "test" }; } };
}
test("작품 페이지는 소유 학생과 최초 대리 업로더, nullable 필드와 version을 구분한다", async () => {
  const result = await getPortfolio(client(path => { expect(path).toBe("/v1/portfolio/students/4/works?page=0&size=20"); return { items: [wire], total: 1, page: 0, size: 20 }; }), "4", 0);
  expect(result.items[0]).toMatchObject({ studentId: "4", uploaderAccountId: "2", uploadedOnBehalf: true, mediaUploadId: null, version: 0 });
  expect(() => parsePortfolioWork({ ...wire, version: undefined })).toThrow();
  expect(() => parsePortfolioWork({ ...wire, uploadedOnBehalf: undefined })).toThrow();
  await expect(getPortfolio(client(() => ({ items: [], total: -1, page: 0, size: 20 })), null, 0)).rejects.toThrow();
});
test("생성, 명시적 공개, 편집, 검토와 내리기는 계약의 명령과 version을 사용한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester = client((path, options) => { requests.push({ path, options }); return wire; });
  const work = parsePortfolioWork(wire);
  const content = { courseId: work.courseId, title: work.title, description: work.description, tool: work.tool, sourceUrl: work.sourceUrl, mediaType: work.mediaType, mediaUrl: null, mediaAltText: null, mediaUploadId: null };
  await savePortfolio(requester, { studentId: "4", content });
  await savePortfolio(requester, { studentId: "4", content, publish: true });
  await savePortfolio(requester, { studentId: "4", content, work });
  await reviewPortfolio(requester, { work, decision: "REQUEST_CHANGES", reviewNote: "설명 보완", publicComment: "공개되면 안 됨" });
  await actOnPortfolio(requester, work, "withdraw");
  expect(requests.map(({ path, options }) => [path, options?.method])).toEqual([
    ["/v1/portfolio/students/4/works", "POST"], ["/v1/portfolio/students/4/works/create-and-publish", "POST"], ["/v1/portfolio/students/4/works/91", "PUT"], ["/v1/portfolio/students/4/works/91/review", "POST"], ["/v1/portfolio/students/4/works/91/withdraw", "POST"],
  ]);
  expect(requests[0].options?.body).not.toHaveProperty("uploaderAccountId");
  expect(requests[2].options?.body).toMatchObject({ version: 0, content: { courseId: 71 } });
  expect(requests[3].options?.body).toMatchObject({ publicComment: null });
  expect(contentBody({ ...content, mediaUploadId: "801", mediaUrl: "https://signed.example/secret" })).toMatchObject({ mediaUploadId: 801, mediaUrl: null });
});
test("링크는 HTTPS만 허용하고 사용자 정보와 실행 스킴을 거부한다", () => {
  for (const url of ["javascript:alert(1)", "//example.com", "https://user:pass@example.com", "https://example.com\\file", "https://example.com/\nfile"]) expect(safePortfolioUrl(url)).toBeUndefined();
  expect(safePortfolioUrl("https://github.com/example/work")).toBe("https://github.com/example/work");
});
test("미디어 PUT이 실패하면 complete와 성공 결과를 만들지 않는다", async () => {
  const paths: string[] = [];
  const requester = client(path => {
    paths.push(path);
    if (path.endsWith("/content")) throw new Error("secret upload URL");
    return { id: 801, state: "UPLOADING", method: "PUT", contentType: "image/png", sizeBytes: 3, uploadUrl: "/api/v1/portfolio/students/4/media-uploads/801/content", uploadExpiresAt: stamp, expiresAt: stamp };
  });
  await expect(uploadPortfolioMedia(requester, "4", new File(["png"], "work.png", { type: "image/png" }))).rejects.toThrow("파일 업로드를 완료하지 못했어요");
  expect(paths.some(path => path.endsWith("/complete"))).toBe(false);
  expect(paths.at(-1)).toBe("/v1/portfolio/students/4/media-uploads/801/revoke");
});
test("서명 PUT은 인증 토큰과 쿠키 없이 파일을 보내고 complete 성공 뒤 ID만 반환한다", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    expect(String(input)).toBe("https://storage.example/file?signature=secret");
    expect(new Headers(init?.headers).has("authorization")).toBe(false);
    expect(init?.credentials).toBe("omit"); expect(init?.referrerPolicy).toBe("no-referrer");
    expect(init?.body).toBeInstanceOf(File);
    return new Response(null, { status: 200 });
  };
  const paths: string[] = [];
  try {
    const result = await uploadPortfolioMedia(client(path => { paths.push(path); return path.endsWith("/complete") ? undefined : { id: 801, state: "UPLOADING", method: "PUT", contentType: "image/png", sizeBytes: 3, uploadUrl: "https://storage.example/file?signature=secret", uploadExpiresAt: stamp, expiresAt: stamp }; }), "4", new File(["png"], "work.png", { type: "image/png" }));
    expect(result).toEqual({ id: "801", studentId: "4", mediaType: "IMAGE" });
    expect(paths).toEqual(["/v1/portfolio/students/4/media-uploads", "/v1/portfolio/students/4/media-uploads/801/complete"]);
  } finally { globalThis.fetch = originalFetch; }
});

test("업로드 검증은 빈 파일·잘못된 형식·용량 초과를 요청 전에 거부한다", async () => {
  const requester = client(() => { throw new Error("요청하면 안 됨"); });
  for (const [type, size] of [["video/mp4", 0], ["image/gif", 1], ["image/png", 10 * 1024 * 1024 + 1], ["video/webm", 200 * 1024 * 1024 + 1]] as const) {
    const file = new File(["x"], "file", { type });
    Object.defineProperty(file, "size", { value: size });
    await expect(uploadPortfolioMedia(requester, "4", file)).rejects.toThrow("200MB 이하");
  }
});

test("complete 거부는 성공으로 표시하지 않고 단계와 폐기 순서를 유지한다", async () => {
  const phases: string[] = []; const paths: string[] = [];
  const requester = client(path => {
    paths.push(path);
    if (path.endsWith("/complete")) throw new Error("파일 검증 실패");
    return { id: 801, state: "UPLOADING", method: "PUT", contentType: "video/webm", sizeBytes: 3, uploadUrl: "/api/v1/portfolio/students/4/media-uploads/801/content", uploadExpiresAt: stamp, expiresAt: stamp };
  });
  await expect(uploadPortfolioMedia(requester, "4", new File(["vid"], "work.webm", { type: "video/webm" }), phase => phases.push(phase))).rejects.toThrow("파일 업로드를 완료하지 못했어요");
  expect(phases).toEqual(["preparing", "uploading", "completing"]);
  expect(paths.map(path => path.split("/").at(-1))).toEqual(["media-uploads", "content", "complete", "revoke"]);
});

test("학생 작품 전체 조회는 최대 크기로 이어 읽어 필터 건수가 현재 페이지에 묶이지 않는다", async () => {
  const paths: string[] = [];
  const result = await getAllStudentPortfolio(client(path => { paths.push(path); const page = Number(new URL(path, "https://x").searchParams.get("page")); return { items: page < 2 ? Array.from({ length: page === 0 ? 100 : 30 }, (_, index) => ({ ...wire, id: page * 100 + index + 1 })) : [], total: 130, page, size: 100 }; }), "4");
  expect(paths).toEqual(["/v1/portfolio/students/4/works?page=0&size=100", "/v1/portfolio/students/4/works?page=1&size=100"]);
  expect(result).toMatchObject({ total: 130, page: 0, size: 130 }); expect(result.items).toHaveLength(130);
});

test("실행 지원 계약이 없는 도구는 링크·배포·영상 대체로만 안내하고 빠진 근거를 알린다", () => {
  expect(Object.values(portfolioRunGuides).map(guide => guide.mode).sort()).toEqual(["deploy", "deploy", "link", "link", "link", "video", "video", "video"]);
  expect(missingRunEvidence({ tool: "TKINTER", sourceUrl: null, mediaType: "NONE" }, false)).toContain("실행 영상이 아직 없어요");
  expect(missingRunEvidence({ tool: "TKINTER", sourceUrl: null, mediaType: "VIDEO" }, false)).toBeNull();
  expect(missingRunEvidence({ tool: "SCRATCH", sourceUrl: "https://scratch.mit.edu/projects/1", mediaType: "NONE" }, true)).toBeNull();
  expect(missingRunEvidence({ tool: "STREAMLIT", sourceUrl: null, mediaType: "NONE" }, false)).toContain("작품 링크나 실행 영상이 없어요");
  const works = [{ status: "APPROVED", mediaType: "VIDEO" }, { status: "APPROVED", mediaType: "NONE" }, { status: "SUBMITTED", mediaType: "NONE" }] as const;
  expect(filterPortfolioWorks([...works], { status: "APPROVED", media: "LINK" })).toHaveLength(1);
  const counts = portfolioFilterCounts([...works], { status: "APPROVED", media: null });
  expect([counts.statusTotal, counts.mediaTotal, counts.byMedia.get("LINK"), counts.byStatus.get("SUBMITTED")]).toEqual([3, 2, 1, 1]);
});
