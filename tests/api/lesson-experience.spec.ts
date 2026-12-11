import { expect, test } from "@playwright/test";
import { markdownChapter, markdownUnits, importedLesson } from "../../src/entities/lesson/markdown-import";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";
import { findLessonContinuation } from "../../src/entities/lesson/lesson-continuation";
import { parseLessonAnswer } from "../../src/entities/lesson/api/lesson-learning-repository";
import type { LessonContentBlock } from "../../src/entities/models";

for (const sample of [
  { name: "백틱 중첩", open: "````text", code: "```python\n## 코드 주석\nprint(1)\n```", close: "````" },
  { name: "물결표 중첩과 다른 구분자", open: "~~~~text", code: "~~~python\n## 코드 주석\n```\n~~~", close: "~~~~~" },
  { name: "닫힘 구분자 뒤의 내용", open: "```text", code: "```python\n## 코드 주석\n``` trailing text", close: "```" },
  { name: "들여쓴 구분자", open: "   ````text", code: "## 코드 주석\n```", close: "   `````" },
]) test(`Markdown ${sample.name} 안의 제목과 코드 원문을 보존한다`, () => {
  const source = ["# 교안", "## 예제", sample.open, sample.code, sample.close, "## 다음 페이지", "본문"].join("\n");
  const units = markdownUnits(markdownChapter("example.md", source));
  expect(units.map(unit => unit.title)).toEqual(["예제", "다음 페이지"]);
  expect(units[0].blocks).toEqual([{ id: expect.any(String), type: "code", language: "text", code: sample.code }]);
  expect(legacyMarkdownToBlocks(lessonBlocksToMarkdown(units[0].blocks))).toEqual(units[0].blocks);
});

test("닫히지 않은 코드 영역의 제목을 챕터명이나 페이지로 사용하지 않는다", () => {
  const chapter = markdownChapter("예제.md", "````text\n# 코드 안 제목\n```\n## 코드 안 페이지");
  expect(chapter.title).toBe("예제");
  const units = markdownUnits(chapter);
  expect(units).toHaveLength(1);
  expect(units[0].blocks[0]).toMatchObject({ type: "code", code: "# 코드 안 제목\n```\n## 코드 안 페이지" });
});

test("Markdown은 BOM·CRLF와 코드 안 제목을 보존하고 실제 ##만 페이지로 나눈다", () => {
  const chapter = markdownChapter("02.md", "\uFEFF# 반복문\r\n\r\n## 첫 페이지\r\n```python\r\n## 코드 주석\r\nprint(1)\r\n```\r\n## 빈 페이지\r\n## 끝\r\n~~~text\r\n## 텍스트 코드\r\n~~~");
  expect(chapter.title).toBe("반복문");
  const units = markdownUnits(chapter);
  expect(units.map(u => u.title)).toEqual(["첫 페이지", "빈 페이지", "끝"]);
  expect(units[0].blocks[0]).toMatchObject({ type: "code", code: "## 코드 주석\nprint(1)" });
  expect(units[2].blocks[0]).toMatchObject({ type: "code", code: "## 텍스트 코드" });
  expect(markdownUnits({ ...chapter, split: false })).toHaveLength(1);
  expect(importedLesson(chapter,"601")).toMatchObject({ importId: chapter.id, visibility: "강사 전용" });
  expect(markdownChapter("image.md", "![설명](./image.png)").warnings).toHaveLength(1);
});
test("문제·미디어·코드의 Markdown 전환은 채점 연결 식별자를 보존한다", () => {
  const blocks: LessonContentBlock[] = [
    { id: "stable-question", type: "question", kind: "choice", prompt: "언어?", choices: ["Python","Java"], required: true },
    { id: "picture", type: "media", uploadId: "77", alt: "설명" },
    { id: "stable-code", type: "code", language: "python", code: "print('hi')" },
  ];
  const parsed = legacyMarkdownToBlocks(lessonBlocksToMarkdown(blocks));
  expect(parsed[0]).toEqual(blocks[0]); expect(parsed[1]).toMatchObject({ type: "media", uploadId: "77" }); expect(parsed[2]).toEqual(blocks[2]);
});
test("학습 재개는 완료 여부와 별개로 가장 최근에 방문한 페이지를 연다", async () => {
  const lesson = importedLesson(markdownChapter("a.md","## 앞\n읽기\n## 뒤\n복습"),"601"); lesson.id="201"; lesson.visibility="학생 공개"; lesson.units!.forEach((unit,i) => unit.id=String(401+i));
  const result = await findLessonContinuation({ id: "601", title: "교안", summary: "", course: "", lessonIds: ["201"] },[lesson],{"201":{lessonId:"201",units:lesson.units!.map((unit,i) => ({unitId:unit.id!,sequence:i+1,attemptCount:0,completedAt:i ? "2026-10-01T00:00:00Z" : null,finalResult:null,canProceed:true,completionType:"READING",submissionBlockIds:[],visitedAt:i ? "2026-10-02T00:00:00Z" : null}))}});
  expect(result?.search).toContain("page=402");
});
test("답안 응답의 알 수 없는 채점 상태를 조용히 성공으로 바꾸지 않는다", () => {
  expect(() => parseLessonAnswer({id:1,lessonId:1,unitId:1,studentId:1,blockId:"a",kind:"essay",answer:"내용",status:"UNKNOWN",feedback:"",version:0,submittedAt:"2026-10-01T00:00:00Z",reviewedAt:null})).toThrow();
});
