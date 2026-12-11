import { expect, test } from "@playwright/test";
import {
  getCampusSettingAudits,
  getCampusSettings,
  updateCampusSettings,
  type CampusSettingsRequester,
} from "../../src/entities/campus-settings/api/campus-settings-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const audit = {
  id: 91,
  actorAccountId: 1,
  actorName: "캠퍼스 관리자",
  fromVersion: 2,
  toVersion: 3,
  changedFields: ["CAMPUS_NAME", "SMS_SENDER_NUMBER"],
  changedAt: "2026-08-21T03:20:00Z",
};

const settings = {
  temporaryPasswordPrefix: "abc_",
  temporaryPasswordDigitCount: 8,
  settingId: 11,
  name: "예시 학원",
  timezone: "Asia/Seoul",
  semesterDefaults: { defaultWeeks: null, configured: false, suggestedDefaultWeeks: 11 },
  sms: { senderNumberMasked: "010-****-5678", senderConfigured: true, providerConfigured: true, ready: true },
  notifications: {
    absence: { enabled: true, timing: "AFTER_CLASS" },
    makeup: { enabled: true, timing: "ONE_DAY_BEFORE" },
    feedback: { enabled: false, timing: "DISABLED" },
  },
  version: 3,
  lastChange: audit,
};

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "settings", headers: new Headers() });

test("캠퍼스 설정 조회는 미설정 학기값과 마스킹·readiness·revision을 보존한다", async () => {
  let requestedPath = "";
  const requester: CampusSettingsRequester = { async request<T>(path): Promise<ApiResponse<T>> { requestedPath = path; return response(settings as T); } };

  const result = await getCampusSettings(requester);

  expect(requestedPath).toBe("/v1/campus/settings");
  expect(result).toMatchObject({
    id: "11", temporaryPasswordPrefix: "abc_", temporaryPasswordDigitCount: 8,
    semesterDefaults: { defaultWeeks: null, configured: false, suggestedDefaultWeeks: 11 },
    sms: { senderNumberMasked: "010-****-5678", ready: true },
    version: 3,
    lastChange: { id: "91", actorAccountId: "1" },
  });
  expect(result).not.toHaveProperty("providerSecret");
});

test("수정은 current-campus PATCH body만 보내고 campusId나 마스크를 보내지 않는다", async () => {
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: CampusSettingsRequester = {
    async request<T>(path, options): Promise<ApiResponse<T>> { request = { path, options }; return response({ ...settings, version: 4 } as T); },
  };

  await updateCampusSettings(requester, {
    name: " 예시 캠퍼스 ", timezone: " Asia/Seoul ", defaultSemesterWeeks: 11,
    smsSenderNumber: " 02-123-4567 ", temporaryPasswordPrefix: "", temporaryPasswordDigitCount: 4,
    absenceNotification: { enabled: true, timing: "after-class" },
    makeupNotification: { enabled: false, timing: "one-day-before" },
    feedbackNotification: { enabled: true, timing: "manual" }, version: 3,
  });

  expect(request).toEqual({
    path: "/v1/campus/settings",
    options: {
      method: "PATCH",
      body: {
        name: "예시 캠퍼스", timezone: "Asia/Seoul", defaultSemesterWeeks: 11,
        smsSenderNumber: "02-123-4567", temporaryPasswordPrefix: "", temporaryPasswordDigitCount: 4,
        absenceNotification: { enabled: true, timing: "AFTER_CLASS" },
        makeupNotification: { enabled: false, timing: "DISABLED" },
        feedbackNotification: { enabled: true, timing: "MANUAL" }, version: 3,
      },
    },
  });
  expect((request as { options: { body: object } }).options.body).not.toHaveProperty("campusId");
  expect((request as { options: { body: object } }).options.body).not.toHaveProperty("senderNumberMasked");
});

test("발신번호를 유지할 때는 필드를 요청 body에서 생략한다", async () => {
  let body: unknown;
  const requester: CampusSettingsRequester = {
    async request<T>(_path, options): Promise<ApiResponse<T>> { body = options?.body; return response(settings as T); },
  };
  await updateCampusSettings(requester, {
    name: settings.name, timezone: settings.timezone, defaultSemesterWeeks: 11,
    absenceNotification: { enabled: true, timing: "after-class" },
    makeupNotification: { enabled: true, timing: "one-day-before" },
    feedbackNotification: { enabled: false, timing: "disabled" }, version: 3,
  });
  expect(body).not.toHaveProperty("smsSenderNumber");
});

test("명시적 발신번호 해제와 학기 미설정은 null로 전송한다", async () => {
  let body: unknown;
  const requester: CampusSettingsRequester = {
    async request<T>(_path, options): Promise<ApiResponse<T>> { body = options?.body; return response({ ...settings, semesterDefaults: { defaultWeeks: null, configured: false, suggestedDefaultWeeks: 11 }, sms: { ...settings.sms, senderNumberMasked: null, senderConfigured: false, ready: false } } as T); },
  };
  await updateCampusSettings(requester, {
    name: settings.name, timezone: settings.timezone, defaultSemesterWeeks: null, smsSenderNumber: null,
    absenceNotification: { enabled: true, timing: "after-class" },
    makeupNotification: { enabled: true, timing: "one-day-before" },
    feedbackNotification: { enabled: false, timing: "disabled" }, version: 3,
  });
  expect(body).toMatchObject({ defaultSemesterWeeks: null, smsSenderNumber: null });
});

test("감사 조회는 limit만 보내고 원문 변경값 없이 stable ID를 매핑한다", async () => {
  let requestedPath = "";
  const requester: CampusSettingsRequester = { async request<T>(path): Promise<ApiResponse<T>> { requestedPath = path; return response([audit] as T); } };
  const result = await getCampusSettingAudits(requester, 20);
  expect(requestedPath).toBe("/v1/campus/settings/audits?limit=20");
  expect(result).toEqual([{ ...audit, id: "91", actorAccountId: "1" }]);
  expect(JSON.stringify(result)).not.toContain("010");
});

test("알 수 없는 timing, unsafe ID와 모순된 readiness 응답을 거부한다", async () => {
  const requester = (data: unknown): CampusSettingsRequester => ({ async request<T>(): Promise<ApiResponse<T>> { return response(data as T); } });
  await expect(getCampusSettings(requester({ ...settings, settingId: Number.MAX_SAFE_INTEGER + 1 }))).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/settingId/) }));
  await expect(getCampusSettings(requester({ ...settings, notifications: { ...settings.notifications, absence: { enabled: true, timing: "LATER" } } }))).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/timing/) }));
  await expect(getCampusSettings(requester({ ...settings, sms: { ...settings.sms, senderNumberMasked: "010-1234-5678" } }))).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/senderNumberMasked/) }));
  await expect(getCampusSettings(requester({ ...settings, sms: { ...settings.sms, providerConfigured: false, ready: true } }))).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/ready/) }));
});
