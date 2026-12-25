import { expect, test } from "@playwright/test";
import { createAiQueries } from "../../src/entities/campus-settings/api/ai";
import { getCampusSettings, updateCampusSettings, type CampusSettingsRequester } from "../../src/entities/campus-settings/api/campus-settings-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "ai", headers: new Headers() });

const settings = {
  settingId: 11, name: "예시 학원", timezone: "Asia/Seoul", temporaryPasswordPrefix: "", temporaryPasswordDigitCount: 6,
  semesterDefaults: { defaultWeeks: null, configured: false, suggestedDefaultWeeks: 11 },
  sms: { senderNumberMasked: null, senderConfigured: false, providerConfigured: true, ready: false },
  notifications: {
    absence: { enabled: true, timing: "AFTER_CLASS" },
    makeup: { enabled: true, timing: "ONE_DAY_BEFORE" },
    feedback: { enabled: false, timing: "DISABLED" },
  },
  aiAssist: { enabled: true, purposes: ["MESSAGE_DRAFT", "OPS_ASSISTANT", "FUTURE_PURPOSE", "FUTURE_PURPOSE"], dailyLimitPerAccount: 30, monthlyBudgetMicroUsd: 20000000 },
  version: 3, lastChange: null,
};

const policies = {
  absenceNotification: { enabled: true, timing: "after-class" },
  makeupNotification: { enabled: true, timing: "one-day-before" },
  feedbackNotification: { enabled: false, timing: "disabled" },
} as const;

test("캠퍼스 설정은 운영 도우미를 알려진 목적으로 읽고 모르는 목적은 저장할 때 그대로 돌려보낸다", async () => {
  let body: unknown;
  const requester: CampusSettingsRequester = {
    async request<T>(_path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
      if (options?.method === "PATCH") body = options.body;
      return response(settings as T);
    },
  };
  const result = await getCampusSettings(requester);
  expect(result.aiAssist).toEqual({
    enabled: true, purposes: ["MESSAGE_DRAFT", "OPS_ASSISTANT"], otherPurposes: ["FUTURE_PURPOSE"],
    dailyLimitPerAccount: 30, monthlyBudgetMicroUsd: 20000000,
  });

  await updateCampusSettings(requester, {
    name: settings.name, timezone: settings.timezone, defaultSemesterWeeks: null, ...policies, version: 3,
    aiAssist: { ...result.aiAssist!, purposes: ["OPS_ASSISTANT"] },
  });
  expect((body as { aiAssist: unknown }).aiAssist).toEqual({
    enabled: true, purposes: ["OPS_ASSISTANT", "FUTURE_PURPOSE"], dailyLimitPerAccount: 30, monthlyBudgetMicroUsd: 20000000,
  });
});

test("캠퍼스 설정의 목적이 문자열이 아니면 계약 오류로 본다", async () => {
  const requester: CampusSettingsRequester = { async request<T>(): Promise<ApiResponse<T>> { return response({ ...settings, aiAssist: { ...settings.aiAssist, purposes: [1] } } as T); } };
  await expect(getCampusSettings(requester)).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/aiAssist\.purposes/) }));
});

test("AI 사용량과 상태는 모르는 목적·예산 상태가 있어도 나머지 값을 읽는다", async () => {
  const requester: CampusSettingsRequester = {
    async request<T>(path: string): Promise<ApiResponse<T>> {
      if (path.endsWith("/status")) return response({ enabled: true, providerReady: true, purposes: ["MESSAGE_DRAFT", "FUTURE_PURPOSE"], remainingToday: 5, campusBudgetState: "FUTURE_STATE" } as T);
      return response({
        month: "2026-12", monthlyBudgetMicroUsd: 20000000, committedMicroUsd: 3000000,
        purposes: [
          { purpose: "MESSAGE_DRAFT", requests: 4, successRate: 1, insertionRate: 0.5, costMicroUsd: 1000000 },
          { purpose: "OPS_ASSISTANT", requests: 2, successRate: 0.5, insertionRate: 0, costMicroUsd: 1500000 },
          { purpose: "FUTURE_PURPOSE", requests: 1, successRate: 1, insertionRate: 0, costMicroUsd: 500000 },
          { purpose: "FUTURE_OTHER", requests: 3, successRate: 1 / 3, insertionRate: 1, costMicroUsd: 200000 },
        ],
      } as T);
    },
  };
  const queries = createAiQueries(requester);
  const signal = new AbortController().signal;
  expect(await queries.status(signal)).toEqual({ enabled: true, providerReady: true, remainingToday: 5, budget: "UNKNOWN" });
  const usage = await queries.usage(signal);
  expect(usage.committed).toBe(3000000);
  expect(usage.rows.map(row => [row.purpose, row.requests])).toEqual([["MESSAGE_DRAFT", 4], ["OPS_ASSISTANT", 2], [null, 4]]);
  // 모르는 목적은 한 행: 성공 2/4, 삽입 1/2(성공 건 기준), 정산 합계
  const other = usage.rows[2];
  expect(other.success).toBeCloseTo(0.5);
  expect(other.insertion).toBeCloseTo(0.5);
  expect(other.cost).toBe(700000);
});

test("모르는 목적만 켜진 설정도 다시 저장할 때 그대로 돌려보낸다", async () => {
  let body: unknown;
  const unknownOnly = { ...settings, aiAssist: { ...settings.aiAssist, purposes: ["FUTURE_A", "FUTURE_B"] } };
  const requester: CampusSettingsRequester = {
    async request<T>(_path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
      if (options?.method === "PATCH") body = options.body;
      return response(unknownOnly as T);
    },
  };
  const result = await getCampusSettings(requester);
  expect(result.aiAssist).toMatchObject({ purposes: [], otherPurposes: ["FUTURE_A", "FUTURE_B"] });
  await updateCampusSettings(requester, { name: settings.name, timezone: settings.timezone, defaultSemesterWeeks: null, ...policies, version: 3, aiAssist: result.aiAssist });
  expect((body as { aiAssist: { purposes: string[] } }).aiAssist.purposes).toEqual(["FUTURE_A", "FUTURE_B"]);
});
