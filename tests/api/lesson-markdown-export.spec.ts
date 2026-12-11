import { expect, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import type { Lesson, LessonContentBlock } from "../../src/entities/models";
import { LESSON_EXPORT_MAX_BYTES, planLessonMarkdownExport } from "../../src/entities/lesson/markdown-export";
import { buildLessonMarkdownZip } from "../../src/entities/lesson/markdown-download";
import { LESSON_MARKDOWN_TEMPLATE, MARKDOWN_PAGE_MARKER, MARKDOWN_PAGE_MARKERS } from "../../src/entities/lesson/markdown-format";
import { importedLesson, markdownChapter, markdownUnits } from "../../src/entities/lesson/markdown-import";
import { downloadLessonAttachment } from "../../src/entities/lesson/api/lesson-media-repository";
import { createApiClient } from "../../src/shared/api/api-client";

const chapter = (): Lesson => importedLesson(markdownChapter("양식.md", LESSON_MARKDOWN_TEMPLATE), "601");
function withMedia() {
  const lesson = chapter();
  lesson.units![0].blocks = [
    { id: "a", type: "paragraph", text: "앞 설명" },
    { id: "m", type: "media", uploadId: "701", alt: "흐름 이미지" },
    { id: "b", type: "paragraph", text: "가운데 설명" },
    { id: "v", type: "media", uploadId: "702", alt: "실행 녹화" },
    { id: "c", type: "paragraph", text: "뒤 설명" },
  ];
  lesson.units![0].resources = [
    { id: "1", uploadId: "701", kind: "file", title: "흐름 이미지", fileName: "../../같은 이름.png", contentType: "image/png", sizeBytes: 3, visibility: "학생 공개" },
    { id: "2", uploadId: "702", kind: "file", title: "실행 녹화", fileName: "녹화 파일.mov", contentType: "video/quicktime", sizeBytes: 3, visibility: "강사 전용" },
  ];
  return lesson;
}
test("양식은 한 챕터 두 페이지이며 본문 소제목과 코드 예시를 만든다", () => {
  const lesson = chapter(); expect(lesson.title).toBe("파이썬 첫걸음");
  expect(lesson.units!.map(unit => unit.title)).toEqual(["화면에 출력하기", "직접 연습하기"]);
  expect(lesson.units![0].blocks).toContainEqual(expect.objectContaining({ type: "code", purpose: "example" }));
});
test("내보낸 챕터의 페이지·본문 제목·코드·문제는 다시 가져와도 구분된다", () => {
  const lesson = chapter();
  const blocks: LessonContentBlock[] = [
    { id: "h", type: "heading", level: 2, text: "본문 제목" },
    { id: "h2", type: "heading", level: 3, text: "작은 제목" },
    { id: "code", type: "code", language: "python", purpose: "practice", code: `# 주석\n${MARKDOWN_PAGE_MARKER}\n## 코드 속 제목\nprint('\`\`\`')` },
    { id: "question", type: "question", kind: "choice", prompt: "언어?", choices: ["Python", "Java"], required: true },
  ];
  lesson.units![0].blocks = blocks;
  lesson.units![0].gradingRules = [{ secret: "NEVER_EXPORT" }] as never;
  const text = planLessonMarkdownExport([lesson]).documents[0].text;
  expect(text).not.toContain("NEVER_EXPORT");
  const parsed = markdownChapter("download.md", text);
  const units = markdownUnits(parsed);
  expect(units.map(unit => unit.title)).toEqual(lesson.units!.map(unit => unit.title));
  expect(units[0].blocks.map(({ id, ...block }) => block)).toEqual(blocks.map(({ id, ...block }) => block));
  expect(markdownUnits({ ...parsed, split: false })).toHaveLength(1);
  expect(markdownUnits({ ...parsed, split: false })[0].blocks.some(block => block.type === "paragraph" && block.text.includes(MARKDOWN_PAGE_MARKER))).toBe(false);
});
test("이전 내보내기 파일의 페이지 표식도 페이지 경계로 읽는다", () => {
  const lesson = chapter();
  const text = planLessonMarkdownExport([lesson]).documents[0].text;
  const legacyMarker = MARKDOWN_PAGE_MARKERS.find(marker => marker !== MARKDOWN_PAGE_MARKER)!;
  const legacy = text.split(MARKDOWN_PAGE_MARKER).join(legacyMarker);
  expect(legacy).not.toContain(MARKDOWN_PAGE_MARKER);
  const units = markdownUnits(markdownChapter("legacy.md", legacy));
  expect(units.map(unit => unit.title)).toEqual(lesson.units!.map(unit => unit.title));
  expect(units.flatMap(unit => unit.blocks).some(block => block.type === "paragraph" && block.text.includes(legacyMarker))).toBe(false);
});

test("ZIP은 원본 바이트·삽입 순서·중복 첨부를 보존하고 안전한 경로를 쓴다", async () => {
  const lesson = withMedia(); const plan = planLessonMarkdownExport([lesson, lesson]);
  expect(plan.assets).toHaveLength(2); expect(plan.documents[0].path).not.toBe(plan.documents[1].path);
  const downloads: string[] = [];
  const blob = await buildLessonMarkdownZip(plan, async id => { downloads.push(id); return new Blob([new Uint8Array([1, 2, 3])]); }, new AbortController().signal, () => {});
  const zip = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  expect(downloads).toEqual(["701", "702"]);
  for (const asset of plan.assets) { expect(asset.path).not.toMatch(/(^|\/)\.\.(\/|$)/); expect([...zip[asset.path]]).toEqual([1, 2, 3]); }
  const text = strFromU8(zip[plan.documents[0].path]);
  expect(text.indexOf("앞 설명")).toBeLessThan(text.indexOf("![흐름 이미지]"));
  expect(text.indexOf("![흐름 이미지]")).toBeLessThan(text.indexOf("가운데 설명"));
  expect(text.indexOf("가운데 설명")).toBeLessThan(text.indexOf("<video controls"));
  expect(text.indexOf("<video controls")).toBeLessThan(text.indexOf("뒤 설명"));
  expect(text).not.toContain("attachment:"); expect(zip["읽어주세요.txt"]).toBeTruthy();
});
test("누락·실패·실제 크기 불일치·초과·취소를 부분 성공으로 처리하지 않는다", async () => {
  const lesson = withMedia(); const plan = planLessonMarkdownExport([lesson]); const signal = new AbortController().signal;
  await expect(buildLessonMarkdownZip(plan, async () => { throw new Error("권한 없음"); }, signal, () => {})).rejects.toThrow("권한 없음");
  await expect(buildLessonMarkdownZip(plan, async () => new Blob(["short"]), signal, () => {})).rejects.toThrow("크기");
  const controller = new AbortController(); controller.abort();
  await expect(buildLessonMarkdownZip(plan, async () => new Blob(), controller.signal, () => {})).rejects.toThrow();
  lesson.units![0].resources[0].sizeBytes = LESSON_EXPORT_MAX_BYTES + 1;
  expect(() => planLessonMarkdownExport([lesson])).toThrow("250MiB");
  lesson.units![0].resources = [];
  expect(() => planLessonMarkdownExport([lesson])).toThrow("연결");
});
test("원본 다운로드는 인증 client의 blob 응답·취소 신호를 사용하고 접근 오류를 전파한다", async () => {
  const calls: string[] = []; const controller = new AbortController();
  const client = createApiClient({ baseUrl: "https://api.example", fetch: async (url, init) => { calls.push(String(url)); expect(init?.signal).toBeTruthy(); return new Response(new Uint8Array([1, 2, 3])); } });
  const blob = await downloadLessonAttachment(client, "701", controller.signal);
  expect(blob.size).toBe(3); expect(calls).toEqual(["https://api.example/v1/lesson-attachment-files/701/content"]);
  await expect(downloadLessonAttachment(client, "../x", controller.signal)).rejects.toThrow("식별자");
  const denied = createApiClient({ baseUrl: "https://api.example", fetch: async () => Response.json({ message: "권한 없음" }, { status: 403 }) });
  await expect(downloadLessonAttachment(denied, "701", controller.signal)).rejects.toMatchObject({ status: 403 });
});

test("긴 한글·이모지 파일명도 확장자와 추출 가능한 경로를 보존한다", () => {
  const lesson = withMedia(); lesson.title = "가😀".repeat(100);
  lesson.units![0].resources[0].fileName = "긴이름😀".repeat(100) + "(.png";
  const plan = planLessonMarkdownExport([lesson]);
  expect(new TextEncoder().encode(plan.documents[0].path).length).toBeLessThan(255);
  expect(new TextEncoder().encode(plan.assets[0].path).length).toBeLessThan(255);
  expect(plan.assets[0].path).toMatch(/\.png$/);
  lesson.units![0].resources[0].fileName = "도표(1.png";
  expect(planLessonMarkdownExport([lesson]).documents[0].text).toContain("%281.png");
});
