import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Lesson } from "../../src/entities/models";
import type { LessonQuestionBlock } from "../../src/entities/lesson/learning";
import { parseLessonDto } from "../../src/entities/lesson/api/lesson-material-dto";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";
import { parseLessonQuestion, removeLessonUpload, retainQuestionResources, setQuestionImage } from "../../src/entities/lesson/question-images";
import { getLessonReadingBlocks } from "../../src/entities/lesson/reading-media";
import { validateLesson } from "../../src/entities/lesson/lesson-validation";
import { planLessonMarkdownExport } from "../../src/entities/lesson/markdown-export";

const image = { uploadId: "701", alt: "", widthPercent: 60 };
const question: LessonQuestionBlock = { id: "q", type: "question", kind: "choice", prompt: "", choices: ["보기 1", "보기 2"], required: true, promptImage: image, choiceImages: [null, image] };
const draft = (): Lesson => ({ id: "201", title: "챕터", summary: "", kind: "document", units: [{ title: "페이지", sequence: 1, blocks: [question], contentSchemaVersion: 1, answerRules: [{ blockId: "q", acceptedAnswers: ["보기 2"], caseSensitive: false }], resources: [{ id: "1", kind: "file", title: "스크래치", fileName: "scratch.png", contentType: "image/png", uploadId: "701", visibility: "학생 공개" }] }] } as Lesson);

test("문제·보기 이미지가 API와 Markdown에 보존되며 첨부를 본문에 중복 표시하지 않는다", () => {
  expect(legacyMarkdownToBlocks(lessonBlocksToMarkdown([question]))).toEqual([question]);
  const dto = JSON.parse(readFileSync(new URL("./fixtures/lesson-page.json", import.meta.url), "utf8")).content[0]; dto.units[0].contentBlocks = [question];
  expect(parseLessonDto(dto).units[0].contentBlocks).toEqual([question]);
  const lesson = draft();
  expect(validateLesson(lesson)).toEqual([]);
  expect(getLessonReadingBlocks(lesson.units![0])).toEqual([question]);
  const exported = planLessonMarkdownExport([lesson]);
  expect(exported.assets).toHaveLength(1);
  expect(exported.documents[0].text).toContain('"choiceImages":[null,');
  expect(exported.documents[0].text).not.toContain("![스크래치]");
});

test("잘못된 크기·정렬·추가 속성을 거부하며 텍스트 문제는 그대로 읽는다", () => {
  for (const invalid of [null, {}, { ...image, widthPercent: 101 }, { ...image, widthPercent: "40" }, { ...image, uploadId: 701 }, { ...image, answer: "secret" }]) expect(parseLessonQuestion({ ...question, promptImage: invalid })).toBeNull();
  for (const choiceImages of [null, [], [image], [null, null, image], [42, null]]) expect(parseLessonQuestion({ ...question, choiceImages })).toBeNull();
  expect(parseLessonQuestion({ ...question, kind: "essay", choices: [], choiceImages: [] })).toBeNull();
  const text = { id: "q", type: "question", kind: "choice", prompt: "질문", choices: ["A", "B"], required: true };
  expect(parseLessonQuestion(text)).toEqual(text);
});

test("이미지 연결 해제와 파일 삭제가 다른 보기·정답을 바꾸지 않는다", () => {
  const changed = setQuestionImage(question, { ...image, uploadId: "702" }, 0);
  expect(changed.choices).toEqual(question.choices);
  expect(setQuestionImage(changed, undefined, 1).choiceImages).toEqual([{ ...image, uploadId: "702" }, null]);
  const blocks = removeLessonUpload([changed], "701");
  expect(blocks[0]).toMatchObject({ choices: question.choices, choiceImages: [{ ...image, uploadId: "702" }, null] });
  expect(blocks[0]).toHaveProperty("promptImage", undefined);
});

test("누락·비공개·영상 참조를 검사하며 이미지 없는 빈 문제는 초안으로 허용한다", () => {
  for (const patch of [{ uploadId: "702" }, { contentType: "video/mp4" }, { visibility: "강사 전용" as const }]) {
    const lesson = draft(); Object.assign(lesson.units![0].resources[0], patch);
    expect(validateLesson(lesson)[0].message).toContain("학생 공개 이미지");
  }
  const lesson = draft(); lesson.units![0].blocks = [setQuestionImage(question, undefined)];
  expect(validateLesson(lesson)).toEqual([]);
  lesson.units![0].resources = [];
  expect(() => planLessonMarkdownExport([lesson])).toThrow("문제 이미지 연결");
});

test("마지막 문제 이미지 교체·해제 시 첨부를 해제하고 다른 위치에서 쓰는 파일은 유지한다", () => {
  const lesson = draft(), resources = lesson.units![0].resources;
  const removed = removeLessonUpload([question], "701");
  expect(retainQuestionResources([question], removed, resources)).toEqual([]);
  expect(retainQuestionResources([question], [setQuestionImage(question, undefined)], resources)).toEqual(resources);
  expect(retainQuestionResources([question], [...removed, { id: "m", type: "media", ...image }], resources)).toEqual(resources);
});
