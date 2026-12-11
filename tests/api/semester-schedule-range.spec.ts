import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { getScheduleRange, type AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import { scheduleRequestWindows, semesterScheduleWindow } from "../../src/entities/schedule/semester-window";
import type { ApiResponse } from "../../src/shared/api/api-client";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/schedule-page.json", import.meta.url), "utf8"));
const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, headers: new Headers(), requestId: "range" });

test("휴강으로 밀린 11회차와 다른 요일의 마지막 수업까지 학기 범위를 계산한다", () => {
  const semester = { id: "1", name: "봄", startDate: "2027-03-01", weekCount: 11, excludedDates: ["2027-03-01", "2027-03-08", "2027-03-15", "2027-03-22", "2027-05-31", "2028-01-01"], memo: "", version: 0 };
  expect(semesterScheduleWindow(semester)).toEqual({ from: "2027-03-01", to: "2027-06-14" });
  expect(semesterScheduleWindow({ ...semester, excludedDates: [] }).to).toBe("2027-05-16");
  expect(scheduleRequestWindows("2027-03-01", "2027-06-07")).toEqual([{ from: "2027-03-01", to: "2027-06-01" }, { from: "2027-06-02", to: "2027-06-07" }]);
});

test("긴 학기의 모든 구간과 페이지를 조회하고 중복 ID를 한 번만 정렬한다", async () => {
  const paths: URLSearchParams[] = [];
  const requester: AuthenticatedRequester = { async request<T>(path) {
    const params = new URL(`https://local${path}`).searchParams; paths.push(params);
    const later = params.get("from") === "2027-06-02";
    const secondPage = params.get("page") === "1";
    const item = { ...fixture.items[0], sessionId: later ? 2 : secondPage ? 1 : 2, date: later ? "2027-06-07" : "2027-03-01" };
    return response({ ...fixture, items: [item], page: Number(params.get("page")), totalPages: later ? 1 : 2, totalElements: 2 } as T);
  } };
  const result = await getScheduleRange(requester, { from: "2027-03-01", to: "2027-06-07", scope: "mine", semesterId: "1" });
  expect(paths.map((p) => [p.get("from"), p.get("to"), p.get("page")])).toEqual([["2027-03-01", "2027-06-01", "0"], ["2027-03-01", "2027-06-01", "1"], ["2027-06-02", "2027-06-07", "0"]]);
  expect(result.sessions.map((s) => [s.id, s.date])).toEqual([["1", "2027-03-01"], ["2", "2027-06-07"]]);
  expect(result.totalElements).toBe(2);
  expect(paths.every((p) => p.get("semesterId") === "1" && p.get("scope") === "mine")).toBe(true);
});

test("취소된 학기 요청은 늦게 응답해도 다음 구간을 조회하거나 결과를 반환하지 않는다", async () => {
  const controller = new AbortController(); let calls = 0;
  const requester: AuthenticatedRequester = { async request<T>(_path, options) {
    calls += 1; expect(options?.signal).toBe(controller.signal); controller.abort(); return response(fixture as T);
  } };
  await expect(getScheduleRange(requester, { from: "2027-03-01", to: "2027-06-07", scope: "mine", signal: controller.signal })).rejects.toThrow();
  expect(calls).toBe(1);
});
