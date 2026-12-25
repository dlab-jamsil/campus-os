import { expect, test } from "@playwright/test";
import { aiAssistFailure, createAiAssistRepository, parseReportDraftResult } from "../../src/entities/ai-assist/api/ai-assist-repository";
import { blockHasMaskToken } from "../../src/entities/portal-report/block-content";
import type { BlockOf } from "../../src/entities/portal-report/block-models";
import type { ReportTemplateSection } from "../../src/entities/report-template/models";
import { applyDraft, applyProblem, isDraftable, numbersIn, writtenSummary } from "../../src/features/ai-assist/report-assist-copy";
import { ApiError } from "../../src/shared/api/api-error";

const response = {
  requestId: 9130,
  blocks: [
    { key: "summary", kind: "TEXT", text: "총평 초안", warnings: ["NUMBER_NOT_IN_SOURCE", "SOMETHING_NEW"] },
    { key: "strengths", kind: "STRENGTH", text: "잘한 점 초안" },
  ],
  omitted: [{ key: "fixes", violations: ["TOO_LONG", "NEW_RULE"] }],
  sourcesUsed: ["ATTENDANCE", "CLASS_LOG", "TEACHER_NOTE", "FUTURE_SOURCE"],
  warnings: ["INPUT_REDACTED"],
  remainingToday: 26,
};

test("리포트 초안 응답은 블록별 경고·누락 사유를 읽고 모르는 값은 버리거나 OTHER로 둔다", () => {
  expect(parseReportDraftResult(response)).toEqual({
    requestId: 9130,
    blocks: [
      { key: "summary", kind: "TEXT", text: "총평 초안", warnings: ["NUMBER_NOT_IN_SOURCE"] },
      { key: "strengths", kind: "STRENGTH", text: "잘한 점 초안", warnings: [] },
    ],
    omitted: [{ key: "fixes", violations: ["TOO_LONG", "OTHER"] }],
    sourcesUsed: ["ATTENDANCE", "CLASS_LOG", "TEACHER_NOTE"],
    inputRedacted: true,
    remainingToday: 26,
  });
  expect(() => parseReportDraftResult({ ...response, blocks: [{ key: "x", kind: "GRADE", text: "" }] })).toThrow();
});

test("리포트 초안 요청은 새 키·숫자 ID·기간 없음·중복 없는 자료로 보내고 빈 메모는 null로 보낸다", async () => {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  const repository = createAiAssistRepository({
    async request<T>(path: string, options?: { body?: unknown }) {
      sent.push({ path, body: options?.body as Record<string, unknown> });
      return { data: response as T, status: 200, headers: new Headers(), requestId: "r" };
    },
  });
  await repository.draftReport({ enrollmentId: "51", semesterId: "101", phase: "ENDING", sources: ["CLASS_LOG", "CLASS_LOG", "ATTENDANCE"], teacherNote: "  ", blockKeys: ["summary"] });
  expect(sent[0].path).toBe("/v1/ai-assist/report-drafts");
  expect(sent[0].body).toMatchObject({ enrollmentId: 51, semesterId: 101, phase: "ENDING", from: null, through: null, sources: ["CLASS_LOG", "ATTENDANCE"], teacherNote: null, blockKeys: ["summary"] });
  expect(Object.keys(sent[0].body).sort()).toEqual(["blockKeys", "enrollmentId", "from", "phase", "requestKey", "semesterId", "sources", "teacherNote", "through"]);
  await repository.draftReport({ enrollmentId: "51", semesterId: "101", phase: "ENDING", sources: [], teacherNote: "메모", blockKeys: ["summary"] });
  expect(sent[1].body.requestKey).not.toBe(sent[0].body.requestKey);
  await expect(repository.draftReport({ enrollmentId: "abc", semesterId: "101", phase: "ENDING", sources: [], teacherNote: "메모", blockKeys: [] })).rejects.toThrow();
});

test("리포트 초안 전용 오류 코드를 안내 종류로 바꾼다", () => {
  const error = (status: number, code: string) => new ApiError({ kind: status === 422 ? "validation" : "http", message: "", status, details: { code } });
  expect(aiAssistFailure(error(404, "AI_ASSIST_REPORT_NOT_FOUND"))).toEqual({ kind: "report-not-found" });
  expect(aiAssistFailure(error(422, "AI_ASSIST_BLOCK_NOT_DRAFTABLE"))).toEqual({ kind: "block-not-draftable" });
  expect(aiAssistFailure(error(422, "AI_ASSIST_SOURCE_EMPTY"))).toEqual({ kind: "source-empty" });
});

const section = (type: ReportTemplateSection["type"], config: ReportTemplateSection["config"] = {}): ReportTemplateSection => ({ key: "k", type, label: "", help: "", required: false, parentVisible: true, config });

test("서술형 블록만 초안 대상이고, 바꾸기·덧붙이기는 길이와 항목 수를 지킨다", () => {
  const text = { key: "summary", type: "TEXT", hidden: false, value: { text: "기존" } } as const;
  expect(isDraftable(text, section("TEXT"))).toBe(true);
  expect(isDraftable({ key: "memo", type: "INTERNAL_NOTE", hidden: false, value: { text: "" } }, section("INTERNAL_NOTE"))).toBe(false);
  expect(isDraftable({ key: "intro", type: "CLASS_INTRO", hidden: false, value: { text: "", source: null } }, section("CLASS_INTRO"))).toBe(false);
  expect(isDraftable({ key: "a", type: "ATTENDANCE", hidden: false, value: {} }, section("ATTENDANCE"))).toBe(false);

  expect(applyDraft(text, "초안", "replace").value).toEqual({ text: "초안" });
  expect(applyDraft(text, "초안", "append").value).toEqual({ text: "기존\n\n초안" });
  expect(writtenSummary(text)).toBe("지금 쓴 내용이");
  expect(applyProblem(text, section("TEXT", { maxLength: 5 }), "초안", "append")).toBe("덧붙이면 5자를 넘어요. 바꾸거나 줄여 주세요.");
  expect(applyProblem(text, section("TEXT", { maxLength: 5 }), "초안", "replace")).toBeNull();
  expect(applyProblem(text, section("TEXT", { maxLength: 3 }), "초안입니다", "replace")).toBe("3자를 넘어 넣을 수 없어요. 줄여 주세요.");

  const strengths: BlockOf<"STRENGTHS"> = { key: "strengths", type: "STRENGTHS", hidden: false, value: { items: [{ goalKey: "loop", text: "있음" }, { goalKey: null, text: " " }] } };
  expect(writtenSummary(strengths)).toBe("지금 적은 항목 1개가");
  expect(applyDraft(strengths, "새 항목", "append").value.items).toHaveLength(3);
  expect(applyDraft(strengths, "새 항목", "replace").value).toEqual({ items: [{ goalKey: null, text: "새 항목" }] });
  expect(applyProblem(strengths, section("STRENGTHS", { max: 2 }), "새 항목", "append")).toBe("항목은 2개까지 적을 수 있어요.");

  const improvements: BlockOf<"IMPROVEMENTS"> = { key: "improvements", type: "IMPROVEMENTS", hidden: false, value: { items: [] } };
  expect(writtenSummary(improvements)).toBeNull();
  // 관련 목표만 고른 항목도 작성한 내용이다.
  expect(writtenSummary({ ...strengths, value: { items: [{ goalKey: "loop", text: "" }] } })).toBe("지금 적은 항목 1개가");
  expect(writtenSummary({ ...improvements, value: { items: [{ goalKey: "branch", issue: "", remedy: "" }] } })).toBe("지금 적은 항목 1개가");
  expect(applyDraft(improvements, "지도 방법", "append").value).toEqual({ items: [{ goalKey: null, issue: "", remedy: "지도 방법" }] });
});

test("초안에 나온 숫자는 단위 %와 함께 여덟 개까지 보이고 나머지는 개수로 알린다", () => {
  expect(numbersIn("2026년 2학기 4개 중 3개, 95% 달성")).toEqual({ shown: ["2026", "2", "4", "3", "95%"], more: 0 });
  expect(numbersIn("1 2 3 4 5 6 7 8 9 10 1")).toEqual({ shown: ["1", "2", "3", "4", "5", "6", "7", "8"], more: 2 });
});

test("가림 표식은 보호자에게 보이는 서술형 블록에서만 찾는다", () => {
  const text = (value: string, hidden = false) => ({ key: "s", type: "TEXT" as const, hidden, value: { text: value } });
  expect(blockHasMaskToken(text("[다른 학생]과 함께"))).toBe(true);
  expect(blockHasMaskToken(text("{{guardian}}님께"))).toBe(true);
  expect(blockHasMaskToken(text("[다른 학생]과 함께", true))).toBe(false);
  expect(blockHasMaskToken(text("[참고] 배열"))).toBe(false);
  expect(blockHasMaskToken({ key: "i", type: "IMPROVEMENTS", hidden: false, value: { items: [{ goalKey: null, issue: "", remedy: "[연락처]로 알려 주세요" }] } })).toBe(true);
  expect(blockHasMaskToken({ key: "m", type: "INTERNAL_NOTE", hidden: false, value: { text: "[이름]" } })).toBe(false);
});
