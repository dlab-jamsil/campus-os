import { expect, test } from "@playwright/test";
import { parseParentReport, parseParentSummary } from "../../src/entities/parent/api/parent-parser";
import { attainmentSentence, attainmentShort, goalScoreStatus, parentReportExcerpt } from "../../src/entities/parent/report-block-config";
import { beginningBlockReport, blockReport, middleBlockReport } from "../e2e/support/parent-block-report-fixture";

test("schemaVersion 2 리포트는 블록 순서와 도달률을 유지하고 모르는 유형은 건너뛴다", () => {
  const report = parseParentReport(blockReport);
  expect(report.blockContent).toMatchObject({ schemaVersion: 2, templateName: "마무리 기본", templateRevision: 3, attainment: { scale: "RUBRIC", passedGoals: 2, totalGoals: 3, rate: 0.6667 } });
  expect(report.blockContent!.blocks.map(block => block.type)).toEqual(["ATTENDANCE", "METRICS", "GOAL_SCORES", "STRENGTHS", "IMPROVEMENTS", "ACHIEVEMENTS", "TEXT"]);
  const achievements = report.blockContent!.blocks.find(block => block.type === "ACHIEVEMENTS");
  expect(achievements?.value).toMatchObject({ workIds: ["21"], certifications: [{ id: "5", title: "코딩 기초 인증", detail: "취득" }] });
  expect(report.sections).toBeNull();
});

test("형식이 깨진 블록 하나는 빼고 나머지 리포트는 읽는다", () => {
  const broken = { ...blockReport, blocks: [{ key: "bad", type: "GOAL_SCORES", label: "목표", value: { items: "not-a-list" } }, ...blockReport.blocks.slice(-1)] };
  const report = parseParentReport(broken);
  expect(report.blockContent!.blocks.map(block => block.key)).toEqual(["closing"]);
  expect(() => parseParentReport({ ...blockReport, schemaVersion: "2" })).toThrow();
  expect(() => parseParentReport({ ...blockReport, blocks: null })).toThrow();
});

test("기존 세 구획·이전 피드백 리포트에는 블록 내용이 생기지 않는다", () => {
  const legacy = { ...blockReport, kind: "LEGACY_FEEDBACK", sections: null, attendanceSummary: null, schemaVersion: undefined, templateName: undefined, templateRevision: undefined, blocks: undefined, attainment: undefined };
  expect(parseParentReport(legacy)).not.toHaveProperty("blockContent");
  const sections = { ...legacy, kind: "REPORT", sections: { learning: "배운 내용", growth: "성장", nextGoal: "다음 목표" } };
  expect(parseParentReport(sections)).not.toHaveProperty("blockContent");
  expect(() => parseParentReport({ ...sections, sections: null })).toThrow();
});

test("학기 초 목표 목록과 부분 채점 PERCENT, 요약 latestReport를 읽는다", () => {
  const beginning = parseParentReport(beginningBlockReport);
  expect(beginning.blockContent!.attainment).toBeNull();
  expect(beginning.blockContent!.blocks[1]).toMatchObject({ type: "GOAL_LIST", value: { studentNote: "처음 배우는 내용도 질문을 잘해서 기대돼요.", goals: [{ goalKey: "loop" }, { goalKey: "if", description: null }] } });
  expect(parentReportExcerpt(beginning)).toBe("이번 학기에는 파이썬으로 생활 속 문제를 해결하는 프로그램을 만듭니다.");
  const middle = parseParentReport(middleBlockReport);
  const scores = middle.blockContent!.blocks[0];
  if (scores.type !== "GOAL_SCORES") throw new Error("GOAL_SCORES expected");
  expect(goalScoreStatus(scores.value.items[0], "PERCENT")).toMatchObject({ label: "80%" });
  expect(goalScoreStatus(scores.value.items[1], "PERCENT")).toMatchObject({ label: "평가 전", tone: "pending" });
  expect(attainmentSentence(scores.value.attainment)).toBe("목표 2개 중 1개를 평가했어요. 나머지 1개는 평가 전이에요.");
  const summary = parseParentSummary({ studentName: "학생", campusName: "학원", timezone: "Asia/Seoul", latestReport: blockReport, nextReport: null, attendance: { total: 0, present: 0, late: 0, absent: 0, unconfirmed: 0 }, nextClass: null, scheduledMakeups: 0, requestedMakeups: 0 });
  expect(summary.latestReport?.blockContent?.blocks).toHaveLength(7);
});

test("도달률 문장은 RUBRIC 통과 개수와 PERCENT 평균을 구분한다", () => {
  const rubric = { scale: "RUBRIC", passLevel: 3, passedGoals: 2, scoredGoals: 3, totalGoals: 3, rate: 0.6667 } as const;
  expect(attainmentSentence(rubric)).toBe("목표 3개 중 2개에 도달했어요.");
  expect(attainmentShort(rubric)).toBe("목표 3개 중 2개 도달");
  expect(attainmentSentence({ ...rubric, scoredGoals: 2, rate: null })).toBe("목표 3개 중 2개를 평가했고 2개에 도달했어요. 나머지 1개는 평가 전이에요.");
  const percent = { scale: "PERCENT", passLevel: null, passedGoals: null, scoredGoals: 2, totalGoals: 2, rate: 0.815 } as const;
  expect(attainmentSentence(percent)).toBe("목표 2개를 모두 평가했고 평균 도달률은 82%예요.");
  expect(attainmentSentence({ ...percent, rate: null })).toBe("목표 2개를 모두 평가했어요.");
  expect(attainmentShort(percent)).toBe("평균 도달률 82%");
  const goal = { goalKey: "a", title: "목표", levels: 4, value: 2, levelLabel: "도움 받아 해결", comment: "", rate: 0.5, passed: false };
  expect(goalScoreStatus(goal, "RUBRIC")).toEqual({ tone: "progress", label: "연습 중", detail: "도움 받아 해결 · 4단계 중 2단계" });
  expect(goalScoreStatus({ ...goal, value: 4, passed: true, levelLabel: null }, "RUBRIC")).toEqual({ tone: "passed", label: "도달", detail: "4단계 중 4단계" });
});

test("척도를 벗어난 점수·백분율 블록은 빼고 나머지를 읽는다", () => {
  const scores = blockReport.blocks.find(block => block.type === "GOAL_SCORES")!;
  const metrics = blockReport.blocks.find(block => block.type === "METRICS")!;
  const over = (value: number) => ({ ...scores, value: { ...scores.value, items: [{ ...(scores.value as { items: object[] }).items[0], value }] } });
  const keys = (blocks: unknown[]) => parseParentReport({ ...blockReport, blocks }).blockContent!.blocks.map(block => block.key);
  expect(keys([over(5), metrics])).toEqual(["metrics"]);
  expect(keys([over(0)])).toEqual([]);
  expect(keys([over(4)])).toEqual(["goalScores"]);
  const percentBlock = { ...scores, value: { attainment: { scale: "PERCENT", passLevel: null, passedGoals: null, scoredGoals: 1, totalGoals: 1, rate: 1 }, items: [{ goalKey: "a", title: "목표", levels: 4, value: 101, levelLabel: null, comment: "", rate: 1, passed: null }] } };
  expect(keys([percentBlock])).toEqual([]);
  expect(keys([{ ...metrics, value: { items: [{ metric: "LESSON_PROGRESS", value: 120 }] } }])).toEqual([]);
  expect(keys([{ ...metrics, value: { items: [{ metric: "WORK_COUNT", value: 120 }] } }])).toEqual(["metrics"]);
});
