import { expect, test } from "@playwright/test";
import { parsePracticeSummary, practicePeriod } from "../../src/entities/student/api/practice-summary-repository";

test("한국 날짜로 오늘은 제외하고 연도와 윤일 경계를 넘어 7일을 조회한다", () => {
  expect(practicePeriod("2027-01-02")).toEqual({ from: "2026-12-26", through: "2027-01-01" });
  expect(practicePeriod("2028-03-01")).toEqual({ from: "2028-02-23", through: "2028-02-29" });
});

test("0점을 기록 없음과 구별하고 잘못된 합계와 불완전한 점수를 거른다", () => {
  const row = { solvedCount: 0, attemptCount: 1, passCount: 0, activeMs: 100, learningScore: 0, maxScore: 100, policyVersion: "v1" };
  expect(parsePracticeSummary(row).score?.value).toBe(0);
  expect(() => parsePracticeSummary({ ...row, activeMs: -1 })).toThrow();
  expect(() => parsePracticeSummary({ ...row, learningScore: null })).toThrow();
});
